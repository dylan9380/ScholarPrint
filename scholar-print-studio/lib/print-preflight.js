const EMU_PER_INCH = 914400;
const POINTS_PER_INCH = 72;

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function getPrintGeometry(sourceWidthInches, sourceHeightInches) {
  const isLandscape = sourceWidthInches > sourceHeightInches;
  const printWidthInches = isLandscape ? 48 : 36;
  const printHeightInches = isLandscape ? 36 : 48;

  return {
    printWidthInches,
    printHeightInches,
    scale: Math.min(
      printWidthInches / sourceWidthInches,
      printHeightInches / sourceHeightInches
    ),
  };
}

function createWarning({
  id,
  points,
  pageWidth,
  pageHeight,
  pixelWidth,
  pixelHeight,
  printWidthInches,
  printHeightInches,
}) {
  if (
    !Number.isFinite(pixelWidth) ||
    !Number.isFinite(pixelHeight) ||
    !Number.isFinite(printWidthInches) ||
    !Number.isFinite(printHeightInches) ||
    pixelWidth <= 0 ||
    pixelHeight <= 0 ||
    printWidthInches <= 0 ||
    printHeightInches <= 0
  ) {
    throw new Error("An embedded image has invalid dimensions.");
  }

  const effectiveDpi = Math.min(
    pixelWidth / printWidthInches,
    pixelHeight / printHeightInches
  );
  if (effectiveDpi >= 150) return null;

  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const left = clamp(Math.min(...xs), 0, pageWidth);
  const top = clamp(Math.min(...ys), 0, pageHeight);
  const right = clamp(Math.max(...xs), 0, pageWidth);
  const bottom = clamp(Math.max(...ys), 0, pageHeight);
  if (right <= left || bottom <= top) return null;

  return {
    id,
    x: (left / pageWidth) * 100,
    y: (top / pageHeight) * 100,
    width: ((right - left) / pageWidth) * 100,
    height: ((bottom - top) / pageHeight) * 100,
    pixelWidth: Math.round(pixelWidth),
    pixelHeight: Math.round(pixelHeight),
    printWidthInches,
    printHeightInches,
    effectiveDpi,
    severity: effectiveDpi < 100 ? "high" : "medium",
  };
}

function multiplyMatrices(left, right) {
  return [
    left[0] * right[0] + left[2] * right[1],
    left[1] * right[0] + left[3] * right[1],
    left[0] * right[2] + left[2] * right[3],
    left[1] * right[2] + left[3] * right[3],
    left[0] * right[4] + left[2] * right[5] + left[4],
    left[1] * right[4] + left[3] * right[5] + left[5],
  ];
}

function transformPoint(matrix, x, y) {
  return {
    x: matrix[0] * x + matrix[2] * y + matrix[4],
    y: matrix[1] * x + matrix[3] * y + matrix[5],
  };
}

function transformedRectangle(matrix, width, height, convertPoint = (point) => point) {
  return [
    convertPoint(transformPoint(matrix, 0, 0)),
    convertPoint(transformPoint(matrix, width, 0)),
    convertPoint(transformPoint(matrix, 0, height)),
    convertPoint(transformPoint(matrix, width, height)),
  ];
}

function toViewportPoint(viewport, point) {
  const [x, y] = viewport.convertToViewportPoint(point.x, point.y);
  return { x, y };
}

function vectorLength(matrix, x, y) {
  return Math.hypot(
    matrix[0] * x + matrix[2] * y,
    matrix[1] * x + matrix[3] * y
  );
}

function getPdfImageDimensions(page, imageId, fallbackDimensions = []) {
  const objects = imageId.startsWith("g_") ? page.commonObjs : page.objs;
  let image;
  if (objects.has(imageId)) {
    image = objects.get(imageId);
  }

  const width = image?.width || fallbackDimensions[0];
  const height = image?.height || fallbackDimensions[1];
  if (!width || !height) {
    throw new Error("An embedded PDF image is missing its pixel dimensions.");
  }

  return { width, height };
}

export async function analyzePdfPage(page, pdfjs, viewport) {
  const operatorList = await page.getOperatorList();
  const sourceWidthInches = viewport.width / POINTS_PER_INCH;
  const sourceHeightInches = viewport.height / POINTS_PER_INCH;
  const printGeometry = getPrintGeometry(sourceWidthInches, sourceHeightInches);
  const warnings = [];
  const stack = [];
  let matrix = [1, 0, 0, 1, 0, 0];

  for (let index = 0; index < operatorList.fnArray.length; index += 1) {
    const operation = operatorList.fnArray[index];
    const args = operatorList.argsArray[index] ?? [];

    if (operation === pdfjs.OPS.save) {
      stack.push(matrix);
      continue;
    }
    if (operation === pdfjs.OPS.restore) {
      matrix = stack.pop() ?? matrix;
      continue;
    }
    if (operation === pdfjs.OPS.paintFormXObjectBegin) {
      stack.push(matrix);
      if (Array.isArray(args[0])) {
        matrix = multiplyMatrices(matrix, args[0]);
      }
      continue;
    }
    if (operation === pdfjs.OPS.paintFormXObjectEnd) {
      matrix = stack.pop() ?? matrix;
      continue;
    }
    if (operation === pdfjs.OPS.transform) {
      matrix = multiplyMatrices(matrix, args);
      continue;
    }

    const isImage = operation === pdfjs.OPS.paintImageXObject;
    const isInlineImage = operation === pdfjs.OPS.paintInlineImageXObject;
    const isRepeatedImage = operation === pdfjs.OPS.paintImageXObjectRepeat;
    if (!isImage && !isInlineImage && !isRepeatedImage) continue;

    const image = isInlineImage
      ? args[0]
      : getPdfImageDimensions(
          page,
          args[0],
          isImage ? [args[1], args[2]] : []
        );
    const pixelWidth = image?.width;
    const pixelHeight = image?.height;
    if (!pixelWidth || !pixelHeight) {
      throw new Error("An embedded PDF image is missing its pixel dimensions.");
    }

    if (isRepeatedImage) {
      const positions = args[3] ?? [];
      for (let position = 0; position + 1 < positions.length; position += 2) {
        const imageMatrix = multiplyMatrices(matrix, [
          args[1],
          0,
          0,
          args[2],
          positions[position],
          positions[position + 1],
        ]);
        warnings.push(
          createWarning({
            id: `pdf-${index}-${position / 2}`,
            points: transformedRectangle(imageMatrix, pixelWidth, pixelHeight, (point) =>
              toViewportPoint(viewport, point)
            ),
            pageWidth: viewport.width,
            pageHeight: viewport.height,
            pixelWidth,
            pixelHeight,
            printWidthInches:
              vectorLength(imageMatrix, pixelWidth, 0) *
              (page.userUnit / POINTS_PER_INCH) *
              printGeometry.scale,
            printHeightInches:
              vectorLength(imageMatrix, 0, pixelHeight) *
              (page.userUnit / POINTS_PER_INCH) *
              printGeometry.scale,
          })
        );
      }
      continue;
    }

    const imageMatrix = multiplyMatrices(matrix, [1, 0, 0, -1, 0, 1]);
    warnings.push(
      createWarning({
        id: `pdf-${index}`,
        points: transformedRectangle(imageMatrix, 1, 1, (point) =>
          toViewportPoint(viewport, point)
        ),
        pageWidth: viewport.width,
        pageHeight: viewport.height,
        pixelWidth,
        pixelHeight,
        printWidthInches:
          vectorLength(imageMatrix, 1, 0) *
          (page.userUnit / POINTS_PER_INCH) *
          printGeometry.scale,
        printHeightInches:
          vectorLength(imageMatrix, 0, 1) *
          (page.userUnit / POINTS_PER_INCH) *
          printGeometry.scale,
      })
    );
  }

  return warnings.filter(Boolean);
}

function parseXml(xml, description) {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (document.getElementsByTagName("parsererror").length) {
    throw new Error(`The ${description} could not be read.`);
  }
  return document;
}

function getElementsByLocalName(node, name) {
  return Array.from(node.getElementsByTagName("*")).filter(
    (element) => element.localName === name
  );
}

function getFirstByLocalName(node, name) {
  return getElementsByLocalName(node, name)[0] ?? null;
}

function resolveArchivePath(partPath, target) {
  const path = target.replace(/\\/g, "/");
  const parts = path.startsWith("/") ? [] : partPath.split("/").slice(0, -1);
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(decodeURIComponent(part));
  }
  return parts.join("/");
}

function getPptxRelationships(files, partPath) {
  const pathParts = partPath.split("/");
  const fileName = pathParts.pop();
  const relationshipPath = [...pathParts, "_rels", `${fileName}.rels`].join("/");
  const bytes = files[relationshipPath];
  if (!bytes) return {};

  const document = parseXml(
    new TextDecoder().decode(bytes),
    "PowerPoint slide relationships"
  );
  return Object.fromEntries(
    getElementsByLocalName(document, "Relationship").map((relationship) => [
      relationship.getAttribute("Id"),
      {
        target: relationship.getAttribute("Target"),
        external: relationship.getAttribute("TargetMode") === "External",
      },
    ])
  );
}

const RASTER_MIME_TYPES = {
  bmp: "image/bmp",
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  png: "image/png",
  tif: "image/tiff",
  tiff: "image/tiff",
  webp: "image/webp",
};

function getRasterMimeType(path, contentTypes) {
  const extension = path.split(".").pop()?.toLowerCase();
  const mimeType = RASTER_MIME_TYPES[extension];
  if (mimeType) return mimeType;

  const declaredType = contentTypes[extension];
  return declaredType?.startsWith("image/") && declaredType !== "image/svg+xml"
    ? declaredType
    : null;
}

function readContentTypes(files) {
  const bytes = files["[Content_Types].xml"];
  if (!bytes) return {};

  const document = parseXml(
    new TextDecoder().decode(bytes),
    "PowerPoint content types"
  );
  return Object.fromEntries(
    getElementsByLocalName(document, "Default").map((entry) => [
      entry.getAttribute("Extension").toLowerCase(),
      entry.getAttribute("ContentType"),
    ])
  );
}

function getAttributeNumber(element, name) {
  const value = Number(element?.getAttribute(name));
  return Number.isFinite(value) ? value : null;
}

function getShapeTransform(shape) {
  const properties = getFirstByLocalName(shape, "spPr");
  const transform = properties && getFirstByLocalName(properties, "xfrm");
  const offset = transform && getFirstByLocalName(transform, "off");
  const extent = transform && getFirstByLocalName(transform, "ext");
  const x = getAttributeNumber(offset, "x");
  const y = getAttributeNumber(offset, "y");
  const width = getAttributeNumber(extent, "cx");
  const height = getAttributeNumber(extent, "cy");
  if (x === null || y === null || width <= 0 || height <= 0) return null;

  const rotation = (Number(transform.getAttribute("rot") || 0) / 60000) * (Math.PI / 180);
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  const localToParent = [
    cosine,
    sine,
    -sine,
    cosine,
    centerX - cosine * centerX + sine * centerY,
    centerY - sine * centerX - cosine * centerY,
  ];

  return {
    matrix: localToParent,
    width,
    height,
    x,
    y,
  };
}

function getGroupMatrix(group) {
  const properties = getFirstByLocalName(group, "grpSpPr");
  const transform = properties && getFirstByLocalName(properties, "xfrm");
  const offset = transform && getFirstByLocalName(transform, "off");
  const extent = transform && getFirstByLocalName(transform, "ext");
  const childOffset = transform && getFirstByLocalName(transform, "chOff");
  const childExtent = transform && getFirstByLocalName(transform, "chExt");
  const x = getAttributeNumber(offset, "x");
  const y = getAttributeNumber(offset, "y");
  const width = getAttributeNumber(extent, "cx");
  const height = getAttributeNumber(extent, "cy");
  const childX = getAttributeNumber(childOffset, "x");
  const childY = getAttributeNumber(childOffset, "y");
  const childWidth = getAttributeNumber(childExtent, "cx");
  const childHeight = getAttributeNumber(childExtent, "cy");

  if (
    [x, y, width, height, childX, childY, childWidth, childHeight].some(
      (value) => value === null
    ) ||
    width <= 0 ||
    height <= 0 ||
    childWidth <= 0 ||
    childHeight <= 0
  ) {
    return [1, 0, 0, 1, 0, 0];
  }

  const scaleX = width / childWidth;
  const scaleY = height / childHeight;
  const rotation = (Number(transform.getAttribute("rot") || 0) / 60000) * (Math.PI / 180);
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  const scaleAndOffset = [
    scaleX,
    0,
    0,
    scaleY,
    x - childX * scaleX,
    y - childY * scaleY,
  ];
  const rotateAboutCenter = [
    cosine,
    sine,
    -sine,
    cosine,
    centerX - cosine * centerX + sine * centerY,
    centerY - sine * centerX - cosine * centerY,
  ];
  return multiplyMatrices(rotateAboutCenter, scaleAndOffset);
}

async function getImagePixelSize(files, path, mimeType, cache) {
  if (!files[path]) {
    throw new Error("An embedded PowerPoint image could not be found in the file.");
  }
  if (!cache.has(path)) {
    const bitmap = await createImageBitmap(new Blob([files[path]], { type: mimeType }));
    cache.set(path, { width: bitmap.width, height: bitmap.height });
    bitmap.close();
  }
  return cache.get(path);
}

export async function analyzePptxSlide(renderer) {
  const slidePath = renderer.slidePaths[0];
  const slideBytes = renderer._files[slidePath];
  if (!slidePath || !slideBytes) {
    throw new Error("The first PowerPoint slide could not be read for resolution checking.");
  }

  const slideDocument = parseXml(
    new TextDecoder().decode(slideBytes),
    "PowerPoint slide"
  );
  const contentTypes = readContentTypes(renderer._files);
  const relationships = getPptxRelationships(renderer._files, slidePath);
  const { cx: slideWidth, cy: slideHeight } = renderer.slideSize;
  const printGeometry = getPrintGeometry(
    slideWidth / EMU_PER_INCH,
    slideHeight / EMU_PER_INCH
  );
  const imageSizeCache = new Map();
  const warnings = [];

  async function visit(container, parentMatrix) {
    for (const element of Array.from(container.children)) {
      if (element.localName === "grpSp") {
        await visit(element, multiplyMatrices(parentMatrix, getGroupMatrix(element)));
        continue;
      }
      if (element.localName !== "pic") continue;

      const blip = getFirstByLocalName(element, "blip");
      const relationId =
        blip?.getAttribute("r:embed") ??
        blip?.getAttributeNS(
          "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
          "embed"
        );
      const relationship = relationId ? relationships[relationId] : null;
      if (!relationship || relationship.external) continue;

      const mediaPath = resolveArchivePath(slidePath, relationship.target);
      const mimeType = getRasterMimeType(mediaPath, contentTypes);
      if (!mimeType) continue;

      const imageSize = await getImagePixelSize(
        renderer._files,
        mediaPath,
        mimeType,
        imageSizeCache
      );
      const shape = getShapeTransform(element);
      if (!shape) {
        throw new Error("A PowerPoint image is missing its placement dimensions.");
      }
      const imageMatrix = multiplyMatrices(parentMatrix, shape.matrix);
      const corners = [
        transformPoint(imageMatrix, shape.x, shape.y),
        transformPoint(imageMatrix, shape.x + shape.width, shape.y),
        transformPoint(imageMatrix, shape.x, shape.y + shape.height),
        transformPoint(imageMatrix, shape.x + shape.width, shape.y + shape.height),
      ];
      const warning = createWarning({
        id: `pptx-${warnings.length}`,
        points: corners.map((point) => ({
          x: (point.x / slideWidth) * 100,
          y: (point.y / slideHeight) * 100,
        })),
        pageWidth: 100,
        pageHeight: 100,
        pixelWidth: imageSize.width,
        pixelHeight: imageSize.height,
        printWidthInches:
          (vectorLength(imageMatrix, shape.width, 0) / EMU_PER_INCH) *
          printGeometry.scale,
        printHeightInches:
          (vectorLength(imageMatrix, 0, shape.height) / EMU_PER_INCH) *
          printGeometry.scale,
      });
      if (warning) warnings.push(warning);
    }
  }

  const shapeTree = getFirstByLocalName(slideDocument, "spTree");
  if (!shapeTree) throw new Error("The first PowerPoint slide has no shape tree.");
  await visit(shapeTree, [1, 0, 0, 1, 0, 0]);
  return warnings;
}
