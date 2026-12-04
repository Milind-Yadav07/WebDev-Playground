const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

function escapeHtml(value) {
    return String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export async function sendPasswordResetOtpEmail({ toEmail, toName, otp, expiresInMinutes = 10 }) {
    const apiKey = process.env.BREVO_API_KEY?.trim();
    const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
    const senderName = process.env.BREVO_SENDER_NAME?.trim() || 'WebDev Playground';

    if (!apiKey || !senderEmail) {
        const err = new Error('Email service is not configured. Please set BREVO_API_KEY and BREVO_SENDER_EMAIL.');
        err.code = 'BREVO_NOT_CONFIGURED';
        throw err;
    }

    const safeName = escapeHtml(toName || 'Developer');
    const safeOtp = escapeHtml(otp);

    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Password Reset OTP</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f5fa;font-family:Inter,Arial,sans-serif;color:#181824;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#ffffff;border:1px solid #e2e6f0;border-radius:16px;padding:32px;">
          <tr>
            <td style="padding-bottom:20px;">
              <span style="display:inline-block;background-color:#A100FF;color:#ffffff;font-family:monospace;font-weight:700;font-size:13px;padding:6px 10px;border-radius:8px;vertical-align:middle;">&lt;/&gt;</span>
              <span style="font-size:18px;font-weight:700;color:#181824;margin-left:8px;vertical-align:middle;">WebDev <span style="color:#A100FF;">Playground</span></span>
            </td>
          </tr>
          <tr>
            <td style="font-size:20px;font-weight:700;color:#181824;padding-bottom:10px;">
              Password Reset Code
            </td>
          </tr>
          <tr>
            <td style="font-size:14px;line-height:1.6;color:#4b5168;padding-bottom:24px;">
              Hi ${safeName},<br />
              Use the verification code below to reset your WebDev Playground account password. This code expires in <strong>${expiresInMinutes} minutes</strong>.
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom:24px;">
              <div style="display:inline-block;background-color:#f4f0ff;border:1px solid #d9b8ff;border-radius:12px;padding:14px 28px;font-family:'JetBrains Mono',Consolas,monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:#7c00cc;">
                ${safeOtp}
              </div>
            </td>
          </tr>
          <tr>
            <td style="font-size:12px;line-height:1.6;color:#646b82;border-top:1px solid #e2e6f0;padding-top:16px;">
              If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const textContent = `Hi ${toName || 'Developer'},\n\nYour WebDev Playground password reset code is: ${otp}\n\nThis code expires in ${expiresInMinutes} minutes.\n\nIf you did not request a password reset, you can safely ignore this email.`;

    const response = await fetch(BREVO_API_URL, {
        method: 'POST',
        headers: {
            'accept': 'application/json',
            'content-type': 'application/json',
            'api-key': apiKey
        },
        body: JSON.stringify({
            sender: {
                name: senderName,
                email: senderEmail
            },
            to: [
                {
                    email: toEmail,
                    name: toName || undefined
                }
            ],
            subject: `${otp} is your WebDev Playground password reset code`,
            htmlContent,
            textContent
        }),
        signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
        const errBody = await response.json().catch(() => null);
        const detail = errBody?.message || `HTTP ${response.status}`;
        console.error('Brevo API send error:', detail);
        const err = new Error('Failed to send OTP email. Please try again later.');
        err.code = 'BREVO_SEND_FAILED';
        err.statusCode = response.status;
        throw err;
    }

    return response.json().catch(() => ({}));
}
