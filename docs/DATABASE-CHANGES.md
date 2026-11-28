# Database change policy

Several app versions can meet the same data: updates, rollbacks, restored old backups, different machines. These rules keep customer and invoice data safe. They come from ticket #30 and are enforced by `tests/migrationPolicy.test.ts`.

1. **Additive first.** A release adds columns or tables. It does not rename or delete existing ones, so an older app can usually ignore the additions and a one-version rollback stays mostly safe. (Test: no migration after the first may contain `DROP TABLE`, `DROP COLUMN` or `RENAME`.)
2. **Remove in two steps.** Stop using a column or table in one release; drop it in a later one. A destructive migration needs the owner's written approval in the PR and its version added to `OWNER_APPROVED_DESTRUCTIVE` in the policy test.
3. **Every migration ships with a data test.** Build a real database in the PREVIOUS layout with rows in every table (`databaseAtVersion` in `tests/migrationHarness.ts`), run the migration, and assert nothing was lost or changed with `lostData`. Expected values come from the data you put in, never from the migration's output.
4. **Never edit a released migration; only append.** `tests/fixtures/released-migrations.json` holds each released migration's SHA-256. A new migration's checksum is added in the same PR.
5. **An older app refuses newer data** and leaves the file untouched (#29, `Database.open`).
6. **The pre-migration safety backup is kept** (`<db>.pre-migration-v<N>.bak`); the harness test checks it exists.
7. **Call out database changes in the changelog**, so a rollback decision is informed.

**PR checklist for any change to `src/infra/migrations.ts`:** new migration appended (not edited); its checksum added to the fixture; a data-preservation test using the harness; no drop/rename (or owner approval recorded); changelog line.
