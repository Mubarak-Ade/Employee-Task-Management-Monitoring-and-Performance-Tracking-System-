import { eq } from "drizzle-orm";
import { hashPassword } from "../modules/auth/auth.password.js";
import { closeDatabase, db } from "./index.js";
import { departments, users } from "./schema/index.js";

const INITIAL_DEPARTMENTS = [
  { name: "Documentation", code: "DOC" },
  { name: "Customs Clearance", code: "CUS" },
  { name: "Operations", code: "OPS" },
  { name: "Logistics", code: "LOG" },
  { name: "Warehousing", code: "WHS" },
  { name: "Accounts", code: "ACC" },
  { name: "Customer Service", code: "CS" },
];

async function seedDepartments(): Promise<void> {
  const existing = await db
    .select({ name: departments.name, code: departments.code })
    .from(departments);
  const existingNames = new Set(existing.map((d) => d.name));
  const existingCodes = new Set(existing.map((d) => d.code));

  const missing = INITIAL_DEPARTMENTS.filter(
    (department) =>
      !existingNames.has(department.name) &&
      !existingCodes.has(department.code),
  );

  if (missing.length > 0) {
    await db.insert(departments).values(missing);
  }

  console.log(
    `Seeded departments: ${missing.length} added, ${existing.length} already present.`,
  );
}

async function seedSuperAdmin(): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required to seed the initial super_admin",
    );
  }

  if (password.length < 8) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters");
  }

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing[0]) {
    console.log(`Initial super_admin already exists (${email}).`);
    return;
  }

  await db.insert(users).values({
    firstName: process.env.SEED_ADMIN_FIRST_NAME?.trim() || "System",
    lastName: process.env.SEED_ADMIN_LAST_NAME?.trim() || "Administrator",
    email,
    passwordHash: await hashPassword(password),
    role: "super_admin",
    departmentId: null,
    isActive: true,
  });

  console.log(`Created initial super_admin (${email}).`);
}

try {
  await seedDepartments();
  await seedSuperAdmin();
} finally {
  await closeDatabase();
}
