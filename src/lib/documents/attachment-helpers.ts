export const MAX_EMAIL_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4 MB serverless payload limit

export interface UploadedAttachmentInfo {
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
  base64Content?: string;
}

/**
 * Reads a selected browser File as raw base64 bytes (without data URI prefix)
 * when within the Vercel/Next.js serverless request body budget.
 */
export function readFileBase64ForEmail(
  file: File,
  maxBytes: number = MAX_EMAIL_ATTACHMENT_BYTES
): Promise<{ base64Content?: string; exceedsLimit: boolean }> {
  if (file.size > maxBytes) {
    return Promise.resolve({ exceedsLimit: true });
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      const base64Content = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      resolve({
        base64Content: base64Content || undefined,
        exceedsLimit: false,
      });
    };
    reader.onerror = () => resolve({ exceedsLimit: false });
    reader.readAsDataURL(file);
  });
}

export interface SmtpSenderOverride {
  host?: string;
  port?: number;
  user: string;
  pass: string;
  fromName?: string;
}

export interface EmailProviderStatus {
  smtpConfigured: boolean;
  smtpUserMasked: string | null;
  resendConfigured: boolean;
  resendFrom: string;
  resendIsSandbox: boolean;
  emailjsConfigured: boolean;
  canSendToExternalRecipients: boolean;
}

const PLACEHOLDER_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "example.edu",
  "test.com",
]);

export function isValidEmailAddress(email?: string | null): boolean {
  if (!email) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isPlaceholderEmailDomain(email?: string | null): boolean {
  if (!email || !isValidEmailAddress(email)) return false;
  const domain = email.trim().toLowerCase().split("@")[1] || "";
  return PLACEHOLDER_DOMAINS.has(domain);
}

export function isDeliverableEmailAddress(email?: string | null): boolean {
  return isValidEmailAddress(email) && !isPlaceholderEmailDomain(email);
}
