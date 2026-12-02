import fs from "fs";
import path from "path";
import crypto from "crypto";
import { MemberRole } from "../../types/multitenant";
import { createAdminClient } from "../supabase/admin";

export interface RegisteredAccount {
  id: string;
  email: string;
  passwordHash: string;
  salt: string;
  name: string;
  role: MemberRole;
  organizationId?: string;
  organizationName?: string;
  organizationType?: "CORPORATE" | "EDUCATIONAL" | "COMMUNITY";
  createdAt: string;
}

import { resolveDataFilePath } from "../data/storage-path";

const isTestEnv = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);
const PROD_ACCOUNTS_FILE = resolveDataFilePath("accounts.json");
const ACCOUNTS_FILE = isTestEnv ? resolveDataFilePath("accounts.test.json") : PROD_ACCOUNTS_FILE;

function hashPassword(password: string, salt: string): string {
  return crypto.createHash("sha256").update(password + salt).digest("hex");
}

function loadAccountsFromDisk(): RegisteredAccount[] {
  try {
    const dir = path.dirname(ACCOUNTS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (isTestEnv && !fs.existsSync(ACCOUNTS_FILE) && fs.existsSync(PROD_ACCOUNTS_FILE)) {
      fs.copyFileSync(PROD_ACCOUNTS_FILE, ACCOUNTS_FILE);
    }
    if (fs.existsSync(ACCOUNTS_FILE)) {
      const content = fs.readFileSync(ACCOUNTS_FILE, "utf-8");
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn("[CredentialsStore] Load error:", err);
  }
  return [];
}

function saveAccountsToDisk(accounts: RegisteredAccount[]): void {
  try {
    const dir = path.dirname(ACCOUNTS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(accounts, null, 2), "utf-8");
  } catch (err) {
    console.warn("[CredentialsStore] Save error:", err);
  }
}

class CredentialsStore {
  private accounts: RegisteredAccount[] = [];

  constructor() {
    this.accounts = loadAccountsFromDisk();
  }

  public register(
    data: {
      email: string;
      password: string;
      name: string;
      role: MemberRole;
      organizationId?: string;
      organizationName?: string;
      organizationType?: "CORPORATE" | "EDUCATIONAL" | "COMMUNITY";
    },
    options?: { syncPasswordToSupabase?: boolean }
  ): RegisteredAccount {
    this.accounts = loadAccountsFromDisk();
    const cleanEmail = data.email.toLowerCase().trim();
    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = hashPassword(data.password, salt);

    // Existing check
    const existingIndex = this.accounts.findIndex((a) => a.email === cleanEmail);
    const id = existingIndex >= 0 ? this.accounts[existingIndex].id : `usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const newAccount: RegisteredAccount = {
      id,
      email: cleanEmail,
      passwordHash,
      salt,
      name: data.name.trim(),
      role: data.role,
      organizationId: data.organizationId,
      organizationName: data.organizationName,
      organizationType: data.organizationType,
      createdAt: new Date().toISOString(),
    };

    if (existingIndex >= 0) {
      this.accounts[existingIndex] = newAccount;
    } else {
      this.accounts.push(newAccount);
    }

    saveAccountsToDisk(this.accounts);

    // Asynchronously synchronize to Supabase
    this.syncToSupabase(newAccount, data.password, options?.syncPasswordToSupabase !== false).catch((err) => {
      console.warn("[CredentialsStore] Supabase async sync notice:", err?.message || err);
    });

    return newAccount;
  }

  /**
   * Ensures a local profile exists without overwriting an existing password hash or Supabase Auth password.
   * Used by OTP login and roster sync so existing user passwords are never clobbered.
   */
  public ensureProfile(data: {
    email: string;
    name: string;
    role: MemberRole;
    organizationId?: string;
    organizationName?: string;
    organizationType?: "CORPORATE" | "EDUCATIONAL" | "COMMUNITY";
  }): RegisteredAccount {
    this.accounts = loadAccountsFromDisk();
    const cleanEmail = data.email.toLowerCase().trim();
    const cleanName = data.name.trim();
    const existingIndex = this.accounts.findIndex((a) => a.email === cleanEmail);

    if (existingIndex >= 0) {
      const existing = this.accounts[existingIndex];
      const shouldUpdateName = Boolean(cleanName && !cleanName.includes("@") && cleanName !== existing.name);
      const updated: RegisteredAccount = {
        ...existing,
        name: shouldUpdateName ? cleanName : existing.name,
        role: data.role || existing.role,
        organizationId: data.organizationId || existing.organizationId,
        organizationName: data.organizationName || existing.organizationName,
        organizationType: data.organizationType || existing.organizationType,
      };
      if (
        updated.name !== existing.name ||
        updated.role !== existing.role ||
        updated.organizationId !== existing.organizationId
      ) {
        this.accounts[existingIndex] = updated;
        saveAccountsToDisk(this.accounts);
      }
      return updated;
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const ephemeralSecret = crypto.randomBytes(24).toString("hex");
    const newAccount: RegisteredAccount = {
      id: `usr-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      email: cleanEmail,
      passwordHash: hashPassword(ephemeralSecret, salt),
      salt,
      name: cleanName || cleanEmail.split("@")[0],
      role: data.role,
      organizationId: data.organizationId,
      organizationName: data.organizationName,
      organizationType: data.organizationType,
      createdAt: new Date().toISOString(),
    };
    this.accounts.push(newAccount);
    saveAccountsToDisk(this.accounts);
    return newAccount;
  }

  /**
   * Updates the local credential cache after a verified Supabase Auth login without writing the password back to Supabase.
   */
  public registerLocalFromExternalAuth(data: {
    email: string;
    password: string;
    name: string;
    role: MemberRole;
    organizationId?: string;
    organizationName?: string;
    organizationType?: "CORPORATE" | "EDUCATIONAL" | "COMMUNITY";
  }): RegisteredAccount {
    return this.register(data, { syncPasswordToSupabase: false });
  }

  public authenticate(email: string, password: string): RegisteredAccount | null {
    this.accounts = loadAccountsFromDisk();
    const cleanEmail = email.toLowerCase().trim();
    const account = this.accounts.find((a) => a.email === cleanEmail);

    if (!account) return null;

    const computed = hashPassword(password, account.salt);
    if (computed === account.passwordHash) {
      return account;
    }

    return null;
  }

  public findByEmail(email: string): RegisteredAccount | null {
    this.accounts = loadAccountsFromDisk();
    const cleanEmail = email.toLowerCase().trim();
    return this.accounts.find((a) => a.email === cleanEmail) || null;
  }

  public getAll(): Omit<RegisteredAccount, "passwordHash" | "salt">[] {
    this.accounts = loadAccountsFromDisk();
    return this.accounts.map(({ id, email, name, role, organizationId, organizationName, organizationType, createdAt }) => ({
      id,
      email,
      name,
      role,
      organizationId,
      organizationName,
      organizationType,
      createdAt,
    }));
  }

  public delete(email: string): boolean {
    this.accounts = loadAccountsFromDisk();
    const cleanEmail = email.toLowerCase().trim();
    const initialLen = this.accounts.length;
    this.accounts = this.accounts.filter((a) => a.email !== cleanEmail);
    if (this.accounts.length !== initialLen) {
      saveAccountsToDisk(this.accounts);
      return true;
    }
    return false;
  }

  public deleteByIdOrEmail(idOrEmail: string): boolean {
    this.accounts = loadAccountsFromDisk();
    const clean = idOrEmail.toLowerCase().trim();
    const initialLen = this.accounts.length;
    this.accounts = this.accounts.filter(
      (a) => a.email.toLowerCase().trim() !== clean && a.id !== idOrEmail
    );
    if (this.accounts.length !== initialLen) {
      saveAccountsToDisk(this.accounts);
      return true;
    }
    return false;
  }

  public clearAllTestingAccounts(): void {
    this.accounts = [];
    saveAccountsToDisk(this.accounts);
  }

  public applyRemoteEvents(
    events: Array<{ action: string; entity_id?: string | null; created_at?: string | null; metadata?: { account?: RegisteredAccount } | null }>
  ): void {
    this.accounts = loadAccountsFromDisk();
    let changed = false;

    for (const evt of events) {
      if (evt.action === "ACCOUNT_UPSERT" && evt.metadata?.account?.email) {
        const remoteAcc = evt.metadata.account;
        const cleanEmail = remoteAcc.email.toLowerCase().trim();
        const idx = this.accounts.findIndex((a) => a.email === cleanEmail);
        if (idx < 0) {
          this.accounts.push({ ...remoteAcc, email: cleanEmail });
          changed = true;
        } else {
          const localTime = Date.parse(this.accounts[idx].createdAt || "0") || 0;
          const remoteTime = Date.parse(remoteAcc.createdAt || evt.created_at || "0") || 0;
          if (remoteTime >= localTime) {
            this.accounts[idx] = { ...this.accounts[idx], ...remoteAcc, email: cleanEmail };
            changed = true;
          }
        }
      } else if (evt.action === "ACCOUNT_DELETE" && evt.entity_id) {
        const cleanEmail = evt.entity_id.toLowerCase().trim();
        const idx = this.accounts.findIndex((a) => a.email === cleanEmail);
        if (idx >= 0) {
          const localTime = Date.parse(this.accounts[idx].createdAt || "0") || 0;
          const deleteTime = Date.parse(evt.created_at || "0") || 0;
          if (deleteTime >= localTime) {
            this.accounts.splice(idx, 1);
            changed = true;
          }
        }
      }
    }

    if (changed) {
      saveAccountsToDisk(this.accounts);
    }
  }

  private async syncToSupabase(
    account: RegisteredAccount,
    rawPassword: string,
    updatePassword: boolean = true
  ) {
    if (isTestEnv) return;
    try {
      const adminClient = createAdminClient();
      if (updatePassword) {
        const { error: createErr } = await adminClient.auth.admin.createUser({
          email: account.email,
          password: rawPassword,
          email_confirm: true,
          user_metadata: {
            full_name: account.name,
            role: account.role,
            organization_id: account.organizationId,
          },
        });
        if (createErr) {
          try {
            const { data: users } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
            const existing = users?.users?.find((u) => u.email?.toLowerCase() === account.email);
            if (existing) {
              await adminClient.auth.admin.updateUserById(existing.id, {
                password: rawPassword,
                email_confirm: true,
                user_metadata: {
                  full_name: account.name,
                  role: account.role,
                  organization_id: account.organizationId,
                },
              });
            }
          } catch {
            // Ignored
          }
        }
      }

      // Upsert profile in Supabase DB
      await adminClient.from("profiles").upsert(
        {
          id: account.id,
          email: account.email,
          full_name: account.name,
          role: account.role === "ORG_ADMIN" || account.role === "ORG_OWNER" ? "ADMIN" : account.role,
          status: "ACTIVE",
        },
        { onConflict: "email" }
      );
    } catch {
      // Ignored for offline/fallback mode
    }
  }
}

export const credentialsStore = new CredentialsStore();

export async function syncCredentialMutationToSupabase(
  action: "ACCOUNT_UPSERT" | "ACCOUNT_DELETE",
  accountOrEmail: RegisteredAccount | string
): Promise<void> {
  if (isTestEnv) return;
  try {
    const adminClient = createAdminClient();
    const isDelete = action === "ACCOUNT_DELETE";
    const email = (typeof accountOrEmail === "string" ? accountOrEmail : accountOrEmail.email)
      .toLowerCase()
      .trim();
    await adminClient.from("audit_logs").insert({
      actor_role: "SYSTEM",
      action,
      entity_type: "USER_ACCOUNT",
      entity_id: email,
      new_status: isDelete ? "DELETED" : "ACTIVE",
      metadata: isDelete ? { email } : { account: accountOrEmail },
    });
  } catch {
    // Non-blocking fallback when Supabase is unreachable
  }
}

export async function syncCredentialsWithSupabase(): Promise<void> {
  if (isTestEnv) return;
  try {
    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("audit_logs")
      .select("action, entity_id, created_at, metadata")
      .eq("entity_type", "USER_ACCOUNT")
      .order("created_at", { ascending: true })
      .limit(1000);

    if (!error && Array.isArray(data) && data.length > 0) {
      credentialsStore.applyRemoteEvents(data);
    }
  } catch {
    // Non-blocking fallback
  }
}
