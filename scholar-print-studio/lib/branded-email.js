export function escapeEmailHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderBrandedEmail({
  preheader,
  eyebrow,
  title,
  intro,
  contentHtml,
  actionUrl,
  actionLabel,
  footerNote,
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://scholarprint.ca";
  const logoUrl = new URL("/scholar-print-mark.svg", siteUrl).toString();
  const actionHtml = actionUrl && actionLabel
    ? `
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px;">
        <tr>
          <td align="center" bgcolor="#FF4D00" style="border-radius:8px;">
            <a href="${escapeEmailHtml(actionUrl)}" style="display:inline-block;padding:14px 22px;color:#121212;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;text-decoration:none;">
              ${escapeEmailHtml(actionLabel)}
            </a>
          </td>
        </tr>
      </table>
    `
    : "";

  return `<!doctype html>
    <html lang="en">
      <body style="margin:0;padding:0;background-color:#F7F6F2;color:#1F2421;font-family:Arial,Helvetica,sans-serif;">
        <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
          ${escapeEmailHtml(preheader)}
        </div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F7F6F2">
          <tr>
            <td align="center" style="padding:32px 14px;">
              <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#FAF9F6;border:1px solid #E2DDD5;border-radius:14px;overflow:hidden;">
                <tr>
                  <td style="padding:0;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td width="100%" height="5" bgcolor="#FF4D00" style="font-size:0;line-height:0;">&nbsp;</td>
                      </tr>
                    </table>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding:24px 30px 22px;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                            <tr>
                              <td width="46" valign="middle">
                                <img src="${escapeEmailHtml(logoUrl)}" width="36" height="35" alt="" style="display:block;width:36px;height:35px;border:0;" />
                              </td>
                              <td valign="middle">
                                <p style="margin:0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:2px;line-height:1.5;">
                                  SCHOLAR PRINT STUDIO
                                </p>
                                <p style="margin:4px 0 0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:1px;">
                                  POSTERS, PRINTED WITH CARE
                                </p>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding:30px;background-color:#ffffff;border-top:1px solid #E2DDD5;">
                          <p style="margin:0 0 10px;color:#FF4D00;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;">
                            ${escapeEmailHtml(eyebrow)}
                          </p>
                          <h1 style="margin:0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:28px;font-weight:bold;letter-spacing:-0.5px;line-height:1.2;">
                            ${escapeEmailHtml(title)}
                          </h1>
                          <p style="margin:14px 0 0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;">
                            ${escapeEmailHtml(intro)}
                          </p>
                          ${contentHtml}
                          ${actionHtml}
                        </td>
                      </tr>
                    </table>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding:18px 30px;background-color:#F2EFE9;border-top:1px solid #E2DDD5;">
                          <p style="margin:0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.6;">
                            ${escapeEmailHtml(footerNote || "Thank you for choosing Scholar Print Studio.")}
                          </p>
                          <p style="margin:7px 0 0;color:#8A8D89;font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:1px;">
                            SCHOLARPRINT.CA · PRINTED WITH CARE
                          </p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>`;
}
