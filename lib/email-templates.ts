const baseStyle = `
  margin: 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  background-color: #f9fafb;
`;

const cardStyle = `
  width: 600px;
  margin: 0 auto;
  background-color: #ffffff;
  border-radius: 8px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.1);
`;

const buttonStyle = `
  display: inline-block;
  padding: 14px 36px;
  background-color: #3CB371;
  color: #ffffff;
  text-decoration: none;
  border-radius: 8px;
  font-weight: 600;
  font-size: 16px;
`;

interface EmailTemplateOptions {
  title: string;
  content: string;
  buttonText?: string;
  buttonLink?: string;
  footer?: string;
}

function createEmailTemplate({
  title,
  content,
  buttonText,
  buttonLink,
  footer = "This is an automated message. Please do not reply to this email.",
}: EmailTemplateOptions): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
</head>
<body style="${baseStyle}">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="padding: 40px 0; text-align: center;">
        <table role="presentation" style="${cardStyle}">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 24px; text-align: center;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 600; color: #111827;">${title}</h1>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="padding: 0 40px 40px;">
              ${content}
              ${
                buttonText && buttonLink
                  ? `
              <table role="presentation" style="width: 100%;">
                <tr>
                  <td style="text-align: center; padding: 24px 0;">
                    <a href="${buttonLink}" style="${buttonStyle}">
                      ${buttonText}
                    </a>
                  </td>
                </tr>
              </table>
              `
                  : ""
              }
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; background-color: #f9fafb; border-top: 1px solid #e5e7eb; border-radius: 0 0 8px 8px;">
              <p style="margin: 0; font-size: 12px; line-height: 16px; color: #6b7280;">
                ${footer}
              </p>
              <p style="margin: 8px 0 0; font-size: 12px; line-height: 16px; color: #9ca3af; text-align: center;">
                &copy; 2025 KeyVault. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

export function getVerificationEmailTemplate(
  verificationLink: string
): string {
  return createEmailTemplate({
    title: "Verify your email",
    content: `
      <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #4b5563;">
        Thanks for signing up for KeyVault! Please verify your email address by clicking the button below.
      </p>
      <p style="margin: 24px 0 0; font-size: 14px; line-height: 20px; color: #6b7280;">
        This link will expire in 24 hours. If you didn't create an account, you can safely ignore this email.
      </p>
    `,
    buttonText: "Verify Email",
    buttonLink: verificationLink,
  });
}

export function getOTPEmailTemplate(otp: string, type: string): string {
  const typeText =
    type === "sign-in"
      ? "sign in to your account"
      : type === "email-verification"
        ? "verify your email"
        : "reset your password";

  return createEmailTemplate({
    title: "Your verification code",
    content: `
      <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #4b5563;">
        Use the code below to ${typeText}:
      </p>
      <div style="text-align: center; padding: 24px 0;">
        <div style="display: inline-block; background-color: #f3f4f6; padding: 16px 32px; border-radius: 8px; font-size: 32px; font-weight: 600; letter-spacing: 8px; color: #111827;">
          ${otp}
        </div>
      </div>
      <p style="margin: 24px 0 0; font-size: 14px; line-height: 20px; color: #6b7280;">
        This code will expire in 10 minutes. If you didn't request this code, you can safely ignore this email.
      </p>
    `,
    footer:
      "For security reasons, never share this code with anyone. KeyVault will never ask you for this code.",
  });
}

export function getPasswordResetEmailTemplate(resetLink: string): string {
  return createEmailTemplate({
    title: "Reset your password",
    content: `
      <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #4b5563;">
        We received a request to reset your password. Click the button below to create a new password:
      </p>
      <p style="margin: 24px 0 0; font-size: 14px; line-height: 20px; color: #6b7280;">
        This link will expire in 15 minutes. If you didn't request a password reset, you can safely ignore this email.
      </p>
    `,
    buttonText: "Reset Password",
    buttonLink: resetLink,
  });
}

export function getWelcomeEmailTemplate(name: string): string {
  return createEmailTemplate({
    title: "Welcome to KeyVault!",
    content: `
      <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #4b5563;">
        Hi ${name || "there"},
      </p>
      <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #4b5563;">
        Your email has been verified successfully! You're all set to start using KeyVault to securely manage your API keys.
      </p>
      <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #4b5563;">
        Get started by creating your first vault and adding your API keys.
      </p>
    `,
    buttonText: "Go to Dashboard",
    buttonLink: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard`,
    footer:
      "Need help getting started? Check out our documentation or contact support.",
  });
}

export function getEmailTemplate(
  type: "sign-in" | "email-verification" | "forget-password",
  otpOrLink: string
): string {
  // If it's a 6-digit code, use OTP template
  if (/^\d{6}$/.test(otpOrLink)) {
    return getOTPEmailTemplate(otpOrLink, type);
  }

  // Otherwise, use link templates
  if (type === "email-verification") {
    return getVerificationEmailTemplate(otpOrLink);
  } else if (type === "forget-password") {
    return getPasswordResetEmailTemplate(otpOrLink);
  }

  // Default to OTP for sign-in
  return getOTPEmailTemplate(otpOrLink, type);
}

// ============================================
// DAY 8-10: TEAM COLLABORATION EMAILS
// ============================================

interface InviteEmailTemplateParams {
  orgName: string;
  inviterName: string;
  inviteLink: string;
  code: string;
  expiresAt: Date;
}

export function getInviteEmailTemplate({
  orgName,
  inviterName,
  inviteLink,
  code,
  expiresAt,
}: InviteEmailTemplateParams): string {
  const expiryText = new Date(expiresAt).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  });

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Invitation to ${orgName}</title>
</head>
<body style="${baseStyle}">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="padding: 40px 0; text-align: center;">
        <table role="presentation" style="${cardStyle}">
          <!-- Logo -->
          <tr>
            <td style="padding: 32px 40px 0; text-align: center;">
              <img src="https://keyvault.space/logo.png" alt="KeyVault" width="56" height="56" style="display: block; margin: 0 auto;" />
            </td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding: 24px 40px 24px; text-align: center; border-bottom: 2px solid #3CB371;">
              <h1 style="margin: 0; font-size: 26px; font-weight: 700; color: #111827;">You're Invited</h1>
              <p style="margin: 12px 0 0; font-size: 16px; color: #4b5563;">
                <strong style="color: #111827;">${inviterName}</strong> invited you to join <strong style="color: #3CB371;">${orgName}</strong>
              </p>
            </td>
          </tr>
          
          <!-- Body -->
          <tr>
            <td style="padding: 32px 40px;">
              <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #4b5563;">
                ${inviterName} has invited you to collaborate on <strong>${orgName}</strong> on KeyVault. 
                You'll be able to securely manage API keys and secrets together with your team.
              </p>
              
              <p style="margin: 0 0 24px; font-size: 16px; line-height: 24px; color: #4b5563;">
                Click the button below to accept this invitation:
              </p>
              
              <!-- CTA Button -->
              <table role="presentation" style="width: 100%;">
                <tr>
                  <td style="text-align: center; padding: 24px 0;">
                    <a href="${inviteLink}" style="${buttonStyle}">
                      Accept Invitation
                    </a>
                  </td>
                </tr>
              </table>
              
              <!-- Alternative: Code -->
              <div style="background-color: #E8F5E9; padding: 20px; border-radius: 8px; border-left: 4px solid #3CB371; margin-top: 24px;">
                <p style="margin: 0 0 8px; font-size: 14px; color: #1B5E3B; font-weight: 500;">
                  Can't click the button? Use this code instead:
                </p>
                <p style="margin: 0; font-size: 28px; font-weight: 700; color: #2E8B57; letter-spacing: 4px; font-family: 'SF Mono', Monaco, 'Courier New', monospace;">
                  ${code}
                </p>
                <p style="margin: 12px 0 0; font-size: 12px; color: #1B5E3B;">
                  Enter this code at <a href="${process.env.NEXT_PUBLIC_APP_URL}/verify-invite" style="color: #3CB371; text-decoration: underline; font-weight: 500;">keyvault.space/verify-invite</a>
                </p>
              </div>
              
              <!-- Link fallback -->
              <p style="margin: 24px 0 0; font-size: 12px; line-height: 18px; color: #6b7280; word-break: break-all;">
                Or copy and paste this link into your browser:<br>
                <a href="${inviteLink}" style="color: #3CB371; text-decoration: underline;">${inviteLink}</a>
              </p>
              
              <!-- Expiry notice -->
              <p style="margin: 24px 0 0; font-size: 13px; line-height: 20px; color: #6b7280;">
                This invitation expires on <strong style="color: #4b5563;">${expiryText}</strong>
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; background-color: #f9fafb; border-top: 2px solid #3CB371; border-radius: 0 0 8px 8px;">
              <p style="margin: 0 0 8px; font-size: 12px; line-height: 16px; color: #6b7280; text-align: center;">
                Not expecting this invitation? You can safely ignore this email.
              </p>
              <p style="margin: 0; font-size: 12px; line-height: 16px; color: #9ca3af; text-align: center;">
                &copy; 2025 KeyVault. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

// ============================================
// CONTACT FORM EMAIL
// ============================================

interface ContactFormEmailParams {
  name: string;
  email: string;
  phone?: string;
  message: string;
}

export function getContactFormEmailTemplate({
  name,
  email,
  phone,
  message,
}: ContactFormEmailParams): string {
  const timestamp = new Date().toLocaleString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    timeZoneName: 'short',
  });

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>New Contact Form Submission</title>
</head>
<body style="${baseStyle}">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td style="padding: 40px 0; text-align: center;">
        <table role="presentation" style="${cardStyle}">
          <!-- Header -->
          <tr>
            <td style="padding: 32px 40px 24px; text-align: center; border-bottom: 2px solid #3CB371;">
              <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #111827;">New Contact Form Submission</h1>
              <p style="margin: 12px 0 0; font-size: 14px; color: #6b7280;">
                Received on ${timestamp}
              </p>
            </td>
          </tr>

          <!-- Contact Details -->
          <tr>
            <td style="padding: 32px 40px;">
              <!-- Name -->
              <div style="margin-bottom: 20px;">
                <p style="margin: 0 0 4px; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px;">
                  Name
                </p>
                <p style="margin: 0; font-size: 16px; color: #111827; font-weight: 500;">
                  ${name}
                </p>
              </div>

              <!-- Email -->
              <div style="margin-bottom: 20px;">
                <p style="margin: 0 0 4px; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px;">
                  Email
                </p>
                <p style="margin: 0; font-size: 16px; color: #111827;">
                  <a href="mailto:${email}" style="color: #3CB371; text-decoration: none;">${email}</a>
                </p>
              </div>

              ${phone ? `
              <!-- Phone -->
              <div style="margin-bottom: 20px;">
                <p style="margin: 0 0 4px; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px;">
                  Phone
                </p>
                <p style="margin: 0; font-size: 16px; color: #111827;">
                  <a href="tel:${phone}" style="color: #3CB371; text-decoration: none;">${phone}</a>
                </p>
              </div>
              ` : ''}

              <!-- Message -->
              <div style="margin-top: 24px; padding: 20px; background-color: #f9fafb; border-radius: 8px; border-left: 4px solid #3CB371;">
                <p style="margin: 0 0 8px; font-size: 12px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px;">
                  Message
                </p>
                <p style="margin: 0; font-size: 15px; line-height: 24px; color: #374151; white-space: pre-wrap;">
${message}
                </p>
              </div>

              <!-- Quick Reply Button -->
              <table role="presentation" style="width: 100%;">
                <tr>
                  <td style="text-align: center; padding: 32px 0 0;">
                    <a href="mailto:${email}?subject=Re: Your KeyVault Inquiry" style="${buttonStyle}">
                      Reply to ${name}
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; background-color: #f9fafb; border-top: 1px solid #e5e7eb; border-radius: 0 0 8px 8px;">
              <p style="margin: 0; font-size: 12px; line-height: 16px; color: #6b7280; text-align: center;">
                This message was sent from the KeyVault contact form.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}
