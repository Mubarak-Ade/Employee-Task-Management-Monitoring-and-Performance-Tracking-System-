interface PgErrorShape {
  code?: unknown;
  constraint?: unknown;
  cause?: unknown;
}

interface PgErrorDetails {
  code: string;
  constraint?: string;
}

function findPgError(err: unknown, depth = 0): PgErrorDetails | null {
  if (!err || typeof err !== "object" || depth > 5) {
    return null;
  }

  const candidate = err as PgErrorShape;
  if (typeof candidate.code === "string") {
    return {
      code: candidate.code,
      constraint:
        typeof candidate.constraint === "string"
          ? candidate.constraint
          : undefined,
    };
  }

  return findPgError(candidate.cause, depth + 1);
}

export function isUniqueViolation(err: unknown): boolean {
  return findPgError(err)?.code === "23505";
}

export function getUniqueViolationConstraint(err: unknown): string | undefined {
  const pgError = findPgError(err);
  return pgError?.code === "23505" ? pgError.constraint : undefined;
}
