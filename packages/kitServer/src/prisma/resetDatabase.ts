/** A client that runs SQL as it's written, as Prisma's does. */
export interface RawRunner {
  $executeRawUnsafe(sql: string): Promise<unknown>;
}

/**
 * Empties the tables of the models, in one statement on Postgres, the rows
 * pointing to them included (`CASCADE`): a spec's database before each
 * test. The models are Prisma's own enum (`Object.values(Prisma.ModelName)`),
 * so a new model is emptied too; never input.
 */
export const resetDatabase = async (
  db: RawRunner,
  models: readonly string[],
): Promise<void> => {
  if (models.length === 0) return;
  const tables = models.map((model) => `"${model}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${tables} CASCADE`);
};
