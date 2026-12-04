import { db, isSqlConfigured } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  if (!isSqlConfigured()) {
    return {
      uid,
      email,
      displayName,
      createdAt: new Date(),
    };
  }
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    return {
      uid,
      email,
      displayName,
      createdAt: new Date(),
    };
  }
}
