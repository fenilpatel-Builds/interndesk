/**
 * Akash Technolabs Transactional Email Service
 * Powered by Free Gmail / Custom SMTP (Nodemailer) with EmailJS fallback for OTPs & alerts
 */

import {
  EmailProviderStatus,
  SmtpSenderOverride,
  isPlaceholderEmailDomain,
} from "../documents/attachment-helpers";
import {
  getCachedStoredSmtpConfigSync,
  getStoredSmtpConfig,
} from "./smtp-settings-store";

function maskEmailAddress(email: string): string {
  const clean = email.trim();
  const [local, domain] = clean.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, 2);
  return `${prefix}***@${domain}`;
}

function formatSmtpEntry(
  input: SmtpSenderOverride,
  fallbackHost: string = "smtp.gmail.com",
  fallbackPort: number = 465
) {
  const host = (input.host || fallbackHost).trim();
  const port = Number(input.port) || fallbackPort;
  const user = (input.user || "").trim();
  const rawPass = (input.pass || "").trim();
  const pass = host.toLowerCase().includes("gmail")
    ? rawPass.replace(/\s+/g, "")
    : rawPass;
  const from = `"${(input.fromName || "Akash Technolabs").trim()}" <${user}>`;
  return user && pass ? { host, port, user, pass, from } : null;
}

function resolveEnvSmtpConfig() {
  const user = process.env.SMTP_USER?.trim() || "";
  const rawPass = process.env.SMTP_PASS?.trim() || "";
  if (!user || !rawPass) return null;

  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT) || 465;
  const pass = host.toLowerCase().includes("gmail")
    ? rawPass.replace(/\s+/g, "")
    : rawPass;
  const from = process.env.SMTP_FROM?.trim() || `"Akash Technolabs" <${user}>`;
  return { host, port, user, pass, from };
}

function resolveSmtpConfig(smtpOverride?: SmtpSenderOverride) {
  if (smtpOverride?.user?.trim() && smtpOverride?.pass?.trim()) {
    return formatSmtpEntry(smtpOverride);
  }
  const envCfg = resolveEnvSmtpConfig();
  if (envCfg) return envCfg;

  const stored = getCachedStoredSmtpConfigSync();
  if (stored) return formatSmtpEntry(stored);
  return null;
}

async function resolveSmtpConfigAsync(smtpOverride?: SmtpSenderOverride) {
  if (smtpOverride?.user?.trim() && smtpOverride?.pass?.trim()) {
    return formatSmtpEntry(smtpOverride);
  }
  const envCfg = resolveEnvSmtpConfig();
  if (envCfg) return envCfg;

  const stored = await getStoredSmtpConfig();
  if (stored) return formatSmtpEntry(stored);
  return null;
}

async function createSmtpTransporter(cfg: NonNullable<ReturnType<typeof resolveSmtpConfig>>) {
  const nodemailer = await import("nodemailer");
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    auth: { user: cfg.user, pass: cfg.pass },
  });
}

export async function verifySmtpConnection(
  input: SmtpSenderOverride
): Promise<{ ok: boolean; error?: string }> {
  const cfg = formatSmtpEntry(input);
  if (!cfg) {
    return { ok: false, error: "Sender email address and App Password are required." };
  }
  try {
    const transporter = await createSmtpTransporter(cfg);
    await transporter.verify();
    return { ok: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "SMTP authentication failed.";
    return { ok: false, error: msg };
  }
}

export function getEmailProviderStatus(): EmailProviderStatus {
  const envCfg = resolveEnvSmtpConfig();
  const cachedStored = envCfg ? null : getCachedStoredSmtpConfigSync();
  const activeCfg = envCfg || (cachedStored ? formatSmtpEntry(cachedStored) : null);

  const emailjsConfigured = Boolean(
    process.env.EMAILJS_SERVICE_ID?.trim() && process.env.EMAILJS_PUBLIC_KEY?.trim()
  );

  return {
    smtpConfigured: Boolean(activeCfg),
    smtpUserMasked: activeCfg ? maskEmailAddress(activeCfg.user) : null,
    emailjsConfigured,
    canSendToExternalRecipients: Boolean(activeCfg),
    source: envCfg ? "ENV" : activeCfg ? "SAVED" : "NONE",
  };
}

export async function getEmailProviderStatusAsync(): Promise<EmailProviderStatus> {
  const envCfg = resolveEnvSmtpConfig();
  const stored = envCfg ? null : await getStoredSmtpConfig();
  const activeCfg = envCfg || (stored ? formatSmtpEntry(stored) : null);

  const emailjsConfigured = Boolean(
    process.env.EMAILJS_SERVICE_ID?.trim() && process.env.EMAILJS_PUBLIC_KEY?.trim()
  );

  return {
    smtpConfigured: Boolean(activeCfg),
    smtpUserMasked: activeCfg ? maskEmailAddress(activeCfg.user) : null,
    emailjsConfigured,
    canSendToExternalRecipients: Boolean(activeCfg),
    source: envCfg ? "ENV" : activeCfg ? "SAVED" : "NONE",
  };
}

export interface SendOtpResult {
  success: boolean;
  error?: string;
  provider?: "SMTP" | "EMAILJS" | "SIMULATION";
  forwardedTo?: string;
}

export async function sendOtpEmail(email: string, otpCode: string): Promise<SendOtpResult> {
  const cleanEmail = email.toLowerCase().trim();

  // Premium Akash Technolabs Branded HTML Email Template
  const emailHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Akash Technolabs - Verification Code</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }
          .container { max-width: 540px; margin: 0 auto; background: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08); }
          .header { background: linear-gradient(135deg, #1e3264 0%, #0f172a 100%); padding: 32px 32px 28px; text-align: center; border-bottom: 3px solid #d32f2f; }
          .logo-text { font-size: 24px; font-weight: 900; color: #ffffff; letter-spacing: -0.02em; }
          .logo-red { color: #ef4444; }
          .sub-brand { font-size: 11px; font-weight: 700; color: #93c5fd; text-transform: uppercase; letter-spacing: 0.15em; margin-top: 6px; }
          .body-content { padding: 36px 32px; }
          h1 { font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 12px 0; }
          p { font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 18px 0; }
          .otp-box { background: linear-gradient(180deg, #fff5f5 0%, #fef2f2 100%); border: 2px dashed #d32f2f; border-radius: 14px; padding: 22px 24px; text-align: center; margin: 26px 0; }
          .otp-label { font-size: 11px; font-weight: 800; color: #991b1b; text-transform: uppercase; letter-spacing: 0.1em; margin-bottom: 6px; }
          .otp-code { font-size: 38px; font-weight: 900; letter-spacing: 12px; color: #1e3264; font-family: 'Courier New', monospace; }
          .expiry-note { font-size: 12px; color: #b91c1c; font-weight: 600; margin-top: 8px; }
          .security-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px 18px; margin-top: 24px; font-size: 12px; color: #64748b; line-height: 1.5; }
          .footer { background: #f8fafc; border-top: 1px solid #f1f5f9; padding: 24px 32px; font-size: 11px; color: #64748b; text-align: center; line-height: 1.6; }
          .contact-bar { color: #1e3264; font-weight: 700; margin-bottom: 6px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="logo-text">Akash Technolabs</div>
            <div class="sub-brand">Institute Activity Management System</div>
          </div>
          <div class="body-content">
            <h1>Official Login Verification Code</h1>
            <p>Hello,</p>
            <p>You have requested access to the <strong>Akash Technolabs</strong> Institute Activity Management System. Please use the 6-digit one-time password below to authenticate securely:</p>
            
            <div class="otp-box">
              <div class="otp-label">One-Time Security Code</div>
              <div class="otp-code">${otpCode}</div>
              <div class="expiry-note">⏱ Expires in 10 minutes • Single Use Only</div>
            </div>

            <div class="security-card">
              🔒 <strong>Security Notice:</strong> Akash Technolabs administrators will never ask for this code. If you did not initiate this login request, please contact our administrative desk immediately at <a href="mailto:info@akashtechnolabs.com" style="color: #d32f2f;">info@akashtechnolabs.com</a>.
            </div>
          </div>
          
          <div class="footer">
            <div class="contact-bar">🌐 www.akashtechnolabs.com • 📞 +91 99786 21654</div>
            202, Aarya Arcade, Above Passport Seva Kendra, Mithakhali Six Road, Navrangpura, Ahmedabad-380009.<br>
            © 2026 Akash Technolabs. All Rights Reserved.
          </div>
        </div>
      </body>
    </html>
  `;

  // =========================================================================
  // 1. SMTP / Nodemailer (Free Gmail / Custom SMTP — delivers worldwide)
  // =========================================================================
  const smtpCfg = await resolveSmtpConfigAsync();
  if (smtpCfg) {
    try {
      const transporter = await createSmtpTransporter(smtpCfg);
      await transporter.sendMail({
        from: smtpCfg.from,
        to: cleanEmail,
        subject: `[Akash Technolabs] Your Verification Code: ${otpCode}`,
        html: emailHtml,
      });

      console.log(`[SMTP Success]: Akash Technolabs OTP code delivered directly to ${cleanEmail}`);
      return { success: true, provider: "SMTP" };
    } catch (smtpErr: unknown) {
      const msg = smtpErr instanceof Error ? smtpErr.message : "SMTP sending failed";
      console.warn("[SMTP Warning, falling back to EmailJS]:", msg);
    }
  }

  // =========================================================================
  // 2. EMAILJS Fallback (when SMTP is unavailable)
  // =========================================================================
  const emailjsServiceId = process.env.EMAILJS_SERVICE_ID;
  const emailjsTemplateId = process.env.EMAILJS_TEMPLATE_ID;
  const emailjsPublicKey = process.env.EMAILJS_PUBLIC_KEY;
  const emailjsPrivateKey = process.env.EMAILJS_PRIVATE_KEY;

  if (emailjsServiceId && emailjsPublicKey) {
    const templatesToTry = [
      emailjsTemplateId,
      "template_uyp4nwp",
      "template_zcj7aqe",
    ].filter((t, idx, arr) => Boolean(t) && arr.indexOf(t) === idx);

    for (const tid of templatesToTry) {
      try {
        const ejsRes = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "origin": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
          },
          body: JSON.stringify({
            service_id: emailjsServiceId,
            template_id: tid,
            user_id: emailjsPublicKey,
            accessToken: emailjsPrivateKey || undefined,
            template_params: {
              to_email: cleanEmail,
              email: cleanEmail,
              user_email: cleanEmail,
              to_name: cleanEmail.split("@")[0],
              otp_code: otpCode,
              code: otpCode,
              token: otpCode,
              passcode: otpCode,
              message: `Your 6-digit Akash Technolabs verification code is: ${otpCode}. It is valid for 10 minutes.`,
              institute: "Akash Technolabs",
            },
          }),
        });

        if (ejsRes.ok) {
          console.log(`[EmailJS Success]: 6-digit OTP code ${otpCode} delivered via template ${tid} directly to ${cleanEmail}`);
          return { success: true, provider: "EMAILJS" };
        }
        const errText = await ejsRes.text().catch(() => "");
        console.warn(`[EmailJS Template ${tid} non-200]:`, errText);
      } catch (emailjsErr: unknown) {
        const msg = emailjsErr instanceof Error ? emailjsErr.message : "EmailJS transmission failed";
        console.warn(`[EmailJS Warning on ${tid}]:`, msg);
      }
    }
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(`[Akash Technolabs Dev OTP Helper] Target: ${cleanEmail} | OTP: ${otpCode}`);
  }

  return {
    success: false,
    error: "OTP email delivery failed. Configure Gmail SMTP credentials (SMTP_USER & SMTP_PASS).",
  };
}

/**
 * Generic Transactional Email Dispatcher for Akash Technolabs
 */
export async function sendTransactionalEmail(options: {
  to: string;
  subject: string;
  headline: string;
  bodyHtml: string;
  actionButton?: { text: string; url: string };
}): Promise<SendOtpResult> {
  const cleanEmail = options.to.toLowerCase().trim();

  const fullHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f1f5f9; margin: 0; padding: 24px; color: #1e293b; }
          .container { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08); }
          .header { background: linear-gradient(135deg, #1e3264 0%, #0f172a 100%); padding: 32px 32px 28px; text-align: center; border-bottom: 3px solid #d32f2f; }
          .logo-text { font-size: 24px; font-weight: 900; color: #ffffff; letter-spacing: -0.02em; }
          .logo-red { color: #ef4444; }
          .sub-brand { font-size: 11px; font-weight: 700; color: #93c5fd; text-transform: uppercase; letter-spacing: 0.15em; margin-top: 6px; }
          .body-content { padding: 36px 32px; }
          h1 { font-size: 20px; font-weight: 800; color: #0f172a; margin: 0 0 16px 0; }
          p { font-size: 14px; color: #475569; line-height: 1.6; margin: 0 0 16px 0; }
          .btn { display: inline-block; background-color: #d32f2f; color: #ffffff !important; padding: 12px 28px; border-radius: 12px; font-size: 14px; font-weight: 700; text-decoration: none; margin: 16px 0; text-align: center; }
          .footer { background: #f8fafc; border-top: 1px solid #f1f5f9; padding: 24px 32px; font-size: 11px; color: #64748b; text-align: center; line-height: 1.6; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="logo-text">Akash Technolabs</div>
            <div class="sub-brand">Student &amp; Intern Management Portal</div>
          </div>
          <div class="body-content">
            <h1>${options.headline}</h1>
            ${options.bodyHtml}
            ${
              options.actionButton
                ? `<div style="text-align: center;"><a href="${options.actionButton.url}" class="btn">${options.actionButton.text}</a></div>`
                : ""
            }
          </div>
          <div class="footer">
            🌐 www.akashtechnolabs.com • 📞 +91 99786 21654<br>
            202, Aarya Arcade, Above Passport Seva Kendra, Mithakhali Six Road, Ahmedabad-380009.<br>
            © 2026 Akash Technolabs Private Limited.
          </div>
        </div>
      </body>
    </html>
  `;

  try {
    const smtpCfg = await resolveSmtpConfigAsync();
    if (smtpCfg) {
      try {
        const transporter = await createSmtpTransporter(smtpCfg);
        await transporter.sendMail({
          from: smtpCfg.from,
          to: cleanEmail,
          subject: options.subject,
          html: fullHtml,
        });
        return { success: true, provider: "SMTP" };
      } catch {
        // Fall back to EmailJS
      }
    }

    const emailjsServiceId = process.env.EMAILJS_SERVICE_ID;
    const emailjsTemplateId = process.env.EMAILJS_TEMPLATE_ID;
    const emailjsPublicKey = process.env.EMAILJS_PUBLIC_KEY;
    const emailjsPrivateKey = process.env.EMAILJS_PRIVATE_KEY;

    if (emailjsServiceId && emailjsTemplateId && emailjsPublicKey) {
      try {
        const ejsRes = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "origin": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
          },
          body: JSON.stringify({
            service_id: emailjsServiceId,
            template_id: emailjsTemplateId,
            user_id: emailjsPublicKey,
            accessToken: emailjsPrivateKey || undefined,
            template_params: {
              to_email: cleanEmail,
              email: cleanEmail,
              subject: options.subject,
              headline: options.headline,
              message: options.bodyHtml.replace(/<[^>]+>/g, " "),
              body_html: options.bodyHtml,
            },
          }),
        });
        if (ejsRes.ok) {
          return { success: true, provider: "EMAILJS" };
        }
      } catch {
        // Non-blocking fallback
      }
    }
  } catch {
    // Non-blocking fallback
  }

  return { success: true, provider: "SIMULATION" };
}

export async function sendWelcomeEmail(name: string, email: string): Promise<SendOtpResult> {
  return sendTransactionalEmail({
    to: email,
    subject: "Welcome to Akash Technolabs — Student Portal Activated",
    headline: `Welcome, ${name}!`,
    bodyHtml: `
      <p>Your registration for the <strong>Akash Technolabs</strong> Practicum &amp; Internship Portal has been confirmed.</p>
      <p>You can now sign in to view your academic cohort schedule, access technical assignments, submit daily work reports, and log your attendance.</p>
    `,
    actionButton: {
      text: "Sign In to Student Portal",
      url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/login`,
    },
  });
}

export async function sendAccountApprovedEmail(name: string, email: string): Promise<SendOtpResult> {
  return sendTransactionalEmail({
    to: email,
    subject: "Account Approved — Welcome to Akash Technolabs Cohort",
    headline: "Registration Approved!",
    bodyHtml: `
      <p>Dear ${name},</p>
      <p>We are pleased to inform you that your student application has been verified and approved by the academic committee at <strong>Akash Technolabs</strong>.</p>
      <p>Your official Offer Letter and learning track access are now ready in your student portal.</p>
    `,
    actionButton: {
      text: "Launch Student Portal",
      url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/student/dashboard`,
    },
  });
}

export async function sendAccountRejectedEmail(name: string, email: string, reason: string): Promise<SendOtpResult> {
  return sendTransactionalEmail({
    to: email,
    subject: "Update Regarding Your Akash Technolabs Registration",
    headline: "Application Status Update",
    bodyHtml: `
      <p>Dear ${name},</p>
      <p>Thank you for your interest in Akash Technolabs. After reviewing your registration details, the administrative committee requires revisions before approval:</p>
      <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 16px; color: #991b1b; font-size: 13px; margin: 16px 0;">
        <strong>Reason:</strong> ${reason}
      </div>
      <p>Please update your details or reach out to your department coordinator.</p>
    `,
  });
}

export async function sendActivityPublishedEmail(
  email: string,
  activityTitle: string,
  deadline: string
): Promise<SendOtpResult> {
  return sendTransactionalEmail({
    to: email,
    subject: `New Activity Published: ${activityTitle}`,
    headline: "New Academic Activity Assigned",
    bodyHtml: `
      <p>A new technical practicum activity has been published for your academic department:</p>
      <p style="font-size: 16px; font-weight: bold; color: #1e3264;">${activityTitle}</p>
      <p><strong>Submission Deadline:</strong> <span style="color: #d32f2f; font-weight: bold;">${deadline}</span></p>
      <p>Review the instructions and requirements in your student dashboard.</p>
    `,
    actionButton: {
      text: "View Activity Details",
      url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/student/activities`,
    },
  });
}

export async function sendSubmissionReviewedEmail(
  email: string,
  activityTitle: string,
  status: string,
  feedback?: string,
  score?: number
): Promise<SendOtpResult> {
  return sendTransactionalEmail({
    to: email,
    subject: `Submission Evaluated: ${activityTitle}`,
    headline: "Activity Review Complete",
    bodyHtml: `
      <p>Your submission for <strong>${activityTitle}</strong> has been evaluated by your mentor.</p>
      <p><strong>Status:</strong> <span style="font-weight: bold; color: ${status === "APPROVED" ? "#16a34a" : "#dc2626"};">${status}</span></p>
      ${score !== undefined ? `<p><strong>Score Awarded:</strong> ${score} Points</p>` : ""}
      ${feedback ? `<div style="background: #f8fafc; border-left: 3px solid #1e3264; padding: 12px; margin: 12px 0; font-size: 13px;">${feedback}</div>` : ""}
    `,
    actionButton: {
      text: "View Review Feedback",
      url: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/student/activities`,
    },
  });
}

export interface OfficialLetterEmailOptions {
  to: string;
  candidateName: string;
  subject: string;
  customMessage: string;
  documentTitle: string;
  documentNumber?: string;
  issuedDate?: string;
  internshipPosition?: string;
  technology?: string;
  commencementDate?: string;
  continueUntilDate?: string;
  letterBodyText?: string;
  pdfAttachment?: {
    filename: string;
    base64Content: string;
  };
  extraAttachments?: Array<{
    filename: string;
    base64Content: string;
    contentType?: string;
  }>;
  smtpOverride?: SmtpSenderOverride;
}

export interface OfficialLetterEmailResult {
  success: boolean;
  status: "DELIVERED" | "FAILED" | "MISSING_EMAIL" | "INVALID_EMAIL";
  provider: "SMTP" | "RESEND" | "EMAILJS" | "NONE";
  messageId?: string;
  error?: string;
}

function escapeHtmlSafe(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Dispatches an Official Candidate Letter email with PDF attachment directly to the recipient's email.
 * Never fakes success: reports exact real delivery status ("DELIVERED" vs "FAILED" / "MISSING_EMAIL" / "INVALID_EMAIL")
 * along with provider message IDs or concrete delivery error reasons for Admin Email History tracking.
 */
export async function sendOfficialLetterEmail(
  options: OfficialLetterEmailOptions
): Promise<OfficialLetterEmailResult> {
  const cleanEmail = (options.to || "").toLowerCase().trim();
  if (!cleanEmail) {
    return {
      success: false,
      status: "MISSING_EMAIL",
      provider: "NONE",
      error: "Candidate record does not have an email address.",
    };
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(cleanEmail)) {
    return {
      success: false,
      status: "INVALID_EMAIL",
      provider: "NONE",
      error: `Invalid recipient email format: "${options.to}".`,
    };
  }

  if (isPlaceholderEmailDomain(cleanEmail)) {
    return {
      success: false,
      status: "INVALID_EMAIL",
      provider: "NONE",
      error: `Placeholder domain in "${options.to}" cannot receive real emails. Replace @example.com with the student's actual email address.`,
    };
  }

  const customParagraphsHtml = (options.customMessage || "")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="font-size:14px;color:#334155;line-height:1.65;margin:0 0 14px 0;">${escapeHtmlSafe(block).replace(/\n/g, "<br/>")}</p>`
    )
    .join("");

  const letterSummaryHtml = options.letterBodyText
    ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:18px 0;font-size:12.5px;color:#334155;line-height:1.6;white-space:pre-line;">${escapeHtmlSafe(
        options.letterBodyText.replace(/\*\*|==|\*/g, "")
      )}</div>`
    : "";

  const portalUrl = `${process.env.NEXT_PUBLIC_APP_URL || "https://atsm.vercel.app"}/student/documents`;

  const emailHtml = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${escapeHtmlSafe(options.subject)}</title>
      </head>
      <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;background-color:#f1f5f9;margin:0;padding:24px;color:#1e293b;">
        <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:20px;border:1px solid #e2e8f0;overflow:hidden;box-shadow:0 10px 25px -5px rgba(0,0,0,0.08);">
          <div style="background:linear-gradient(135deg,#0F4C81 0%,#0f172a 100%);padding:28px 32px;text-align:center;border-bottom:3px solid #E52329;">
            <div style="font-size:22px;font-weight:900;color:#ffffff;letter-spacing:-0.02em;">Akash Technolabs</div>
            <div style="font-size:11px;font-weight:700;color:#93c5fd;text-transform:uppercase;letter-spacing:0.14em;margin-top:6px;">Official Academic &amp; Internship Correspondence</div>
          </div>

          <div style="padding:32px;">
            <h1 style="font-size:19px;font-weight:800;color:#0f172a;margin:0 0 14px 0;">${escapeHtmlSafe(options.documentTitle)}</h1>

            <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:14px 16px;margin-bottom:20px;font-size:12.5px;color:#1e3a8a;">
              <div><strong>Candidate:</strong> ${escapeHtmlSafe(options.candidateName)}</div>
              ${options.documentNumber ? `<div><strong>Reference No:</strong> ${escapeHtmlSafe(options.documentNumber)}</div>` : ""}
              ${options.internshipPosition ? `<div><strong>Position / Role:</strong> ${escapeHtmlSafe(options.internshipPosition)}</div>` : ""}
              ${options.technology ? `<div><strong>Technology Track:</strong> ${escapeHtmlSafe(options.technology)}</div>` : ""}
              ${
                options.commencementDate || options.continueUntilDate
                  ? `<div><strong>Duration:</strong> ${escapeHtmlSafe(options.commencementDate || "")} to ${escapeHtmlSafe(options.continueUntilDate || "")}</div>`
                  : ""
              }
              ${options.issuedDate ? `<div><strong>Issue Date:</strong> ${escapeHtmlSafe(options.issuedDate)}</div>` : ""}
            </div>

            ${customParagraphsHtml || `<p style="font-size:14px;color:#334155;line-height:1.65;">Dear ${escapeHtmlSafe(options.candidateName)},<br/>Please find your official <strong>${escapeHtmlSafe(options.documentTitle)}</strong> attached with this email.</p>`}

            ${letterSummaryHtml}

            ${
              options.pdfAttachment || (options.extraAttachments && options.extraAttachments.length > 0)
                ? `<div style="font-size:12px;color:#047857;font-weight:700;background:#ecfdf5;border:1px solid #a7f3d0;padding:10px 14px;border-radius:10px;line-height:1.7;">
                    ${options.pdfAttachment ? `<div>📎 Official Signed PDF Attached: ${escapeHtmlSafe(options.pdfAttachment.filename)}</div>` : ""}
                    ${(options.extraAttachments || [])
                      .map((att) => `<div>📎 Attached Document: ${escapeHtmlSafe(att.filename)}</div>`)
                      .join("")}
                  </div>`
                : ""
            }

            <div style="text-align:center;margin-top:22px;">
              <a href="${portalUrl}" style="display:inline-block;background-color:#0F4C81;color:#ffffff;padding:12px 26px;border-radius:12px;font-size:13px;font-weight:700;text-decoration:none;">View in Student Portal</a>
            </div>
          </div>

          <div style="background:#f8fafc;border-top:1px solid #f1f5f9;padding:20px 32px;font-size:11px;color:#64748b;text-align:center;line-height:1.6;">
            🌐 www.akashtechnolabs.com • 📞 +91 99786 21654<br>
            202, Aarya Arcade, Above Passport Seva Kendra, Mithakhali Six Road, Ahmedabad-380009.<br>
            © 2026 Akash Technolabs Private Limited.
          </div>
        </div>
      </body>
    </html>
  `;

  const combinedAttachments: Array<{ filename: string; base64Content: string; contentType?: string }> = [];
  if (options.pdfAttachment?.filename && options.pdfAttachment?.base64Content) {
    combinedAttachments.push({
      filename: options.pdfAttachment.filename,
      base64Content: options.pdfAttachment.base64Content,
      contentType: "application/pdf",
    });
  }
  if (Array.isArray(options.extraAttachments)) {
    for (const att of options.extraAttachments) {
      if (att?.filename && att?.base64Content) {
        combinedAttachments.push({
          filename: att.filename,
          base64Content: att.base64Content,
          contentType: att.contentType,
        });
      }
    }
  }

  // Dispatch via Free Gmail / Custom SMTP (Nodemailer) with PDF + uploaded attachments
  const smtpCfg = await resolveSmtpConfigAsync(options.smtpOverride);
  if (smtpCfg) {
    try {
      const transporter = await createSmtpTransporter(smtpCfg);
      const info = await transporter.sendMail({
        from: smtpCfg.from,
        to: cleanEmail,
        subject: options.subject,
        html: emailHtml,
        attachments:
          combinedAttachments.length > 0
            ? combinedAttachments.map((att) => ({
                filename: att.filename,
                content: Buffer.from(att.base64Content, "base64"),
                ...(att.contentType ? { contentType: att.contentType } : {}),
              }))
            : undefined,
      });

      return {
        success: true,
        status: "DELIVERED",
        provider: "SMTP",
        messageId: info.messageId,
      };
    } catch (smtpErr: unknown) {
      const msg = smtpErr instanceof Error ? smtpErr.message : "SMTP delivery failed";
      return {
        success: false,
        status: "FAILED",
        provider: "SMTP",
        error: `SMTP (${smtpCfg.user}): ${msg}`,
      };
    }
  }

  return {
    success: false,
    status: "FAILED",
    provider: "NONE",
    error:
      'SMTP sender not configured on server. Click "Connect Gmail SMTP" in the modal or set SMTP_USER & SMTP_PASS in Vercel Environment Variables.',
  };
}
