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
  const actionHtml = actionUrl && actionLabel
    ? `
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px;">
        <tr>
          <td align="center" bgcolor="#D95338" style="border-radius:8px;">
            <a href="${escapeEmailHtml(actionUrl)}" style="display:inline-block;padding:14px 22px;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;text-decoration:none;">
              ${escapeEmailHtml(actionLabel)}
            </a>
          </td>
        </tr>
      </table>
    `
    : "";

  return `<!doctype html>
    <html lang="en">
      <body style="margin:0;padding:0;background-color:#F4F1EB;color:#1F2421;font-family:Arial,Helvetica,sans-serif;">
        <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
          ${escapeEmailHtml(preheader)}
        </div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#F4F1EB">
          <tr>
            <td align="center" style="padding:32px 14px;">
              <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#FAF9F6;border:1px solid #E2DDD5;border-radius:14px;overflow:hidden;">
                <tr>
                  <td style="padding:0;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td width="25%" height="5" bgcolor="#06B6D4" style="font-size:0;line-height:0;">&nbsp;</td>
                        <td width="25%" height="5" bgcolor="#EC4899" style="font-size:0;line-height:0;">&nbsp;</td>
                        <td width="25%" height="5" bgcolor="#EAB308" style="font-size:0;line-height:0;">&nbsp;</td>
                        <td width="25%" height="5" bgcolor="#D95338" style="font-size:0;line-height:0;">&nbsp;</td>
                      </tr>
                    </table>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding:24px 30px 22px;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                            <tr>
                              <td valign="middle">
                                <p style="margin:0;color:#1F2421;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:2px;line-height:1.5;">
                                  SCHOLAR PRINT STUDIO
                                </p>
                                <p style="margin:4px 0 0;color:#5C615E;font-family:Arial,Helvetica,sans-serif;font-size:10px;letter-spacing:1px;">
                                  ACADEMIC POSTER PRINTING
                                </p>
                              </td>
                              <td width="60" align="right" valign="middle">
                                <table role="presentation" width="44" cellpadding="0" cellspacing="0" border="0" style="width:44px;border:1px solid #E2DDD5;background-color:#ffffff;">
                                  <tr><td height="5" bgcolor="#1F2421" style="font-size:0;line-height:0;">&nbsp;</td></tr>
                                  <tr><td height="3" style="font-size:0;line-height:0;">&nbsp;</td></tr>
                                  <tr><td height="13" bgcolor="#D95338" style="font-size:0;line-height:0;">&nbsp;</td></tr>
                                  <tr><td height="3" style="font-size:0;line-height:0;">&nbsp;</td></tr>
                                  <tr><td height="7" bgcolor="#06B6D4" style="font-size:0;line-height:0;">&nbsp;</td></tr>
                                  <tr><td height="3" style="font-size:0;line-height:0;">&nbsp;</td></tr>
                                  <tr><td height="7" bgcolor="#EAB308" style="font-size:0;line-height:0;">&nbsp;</td></tr>
                                </table>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="padding:30px;background-color:#ffffff;border-top:1px solid #E2DDD5;">
                          <p style="margin:0 0 10px;color:#D95338;font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;">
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
