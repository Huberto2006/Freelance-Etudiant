import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Refonte bidirectionnelle du module Livraisons :
 * - Nouveaux statuts de livraison : 'brouillon', 'resoumise'
 * - Nouveau type de notification : 'livraison_resoumise'
 * - Colonnes de suivi de version, revisions et brouillon sur `livraisons`
 * - Table `livraison_versions` (historique immuable V1..Vn + pieces jointes correction)
 * - Colonne `livraison_id` sur `messages` (discussion liee a une livraison)
 * - Reprise non destructive des livraisons et historiques existants.
 */
export class RefonteLivraisonsBidirectionnelle1815000000000
  implements MigrationInterface
{
  name = 'RefonteLivraisonsBidirectionnelle1815000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."livraisons_statut_enum" ADD VALUE IF NOT EXISTS 'brouillon'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."livraisons_statut_enum" ADD VALUE IF NOT EXISTS 'resoumise'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."notifications_type_enum" ADD VALUE IF NOT EXISTS 'livraison_resoumise'`,
    );

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'livraison_versions_statut_enum'
        ) THEN
          CREATE TYPE "public"."livraison_versions_statut_enum" AS ENUM (
            'soumise',
            'correction_demandee',
            'acceptee'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "livraisons"
        ADD COLUMN IF NOT EXISTS "plateforme" varchar(20),
        ADD COLUMN IF NOT EXISTS "pieces_jointes_correction" jsonb,
        ADD COLUMN IF NOT EXISTS "numero_version_courante" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "nombre_revisions" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "max_revisions" integer,
        ADD COLUMN IF NOT EXISTS "brouillon_donnees" jsonb
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "livraison_versions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "livraison_id" uuid NOT NULL,
        "numero_version" integer NOT NULL,
        "auteur_id" uuid,
        "methode" varchar(20),
        "fichier_url" varchar(500),
        "pieces_jointes" jsonb,
        "lien_livrable" varchar(500),
        "plateforme" varchar(20),
        "branche" varchar(255),
        "commentaire_soumission" text,
        "statut" "public"."livraison_versions_statut_enum" NOT NULL DEFAULT 'soumise',
        "date_soumission" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "commentaire_correction" text,
        "pieces_jointes_correction" jsonb,
        "decideur_id" uuid,
        "date_decision" timestamptz,
        "date_creation" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "PK_livraison_versions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_livraison_versions_livraison" FOREIGN KEY ("livraison_id") REFERENCES "livraisons"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_livraison_versions_auteur" FOREIGN KEY ("auteur_id") REFERENCES "utilisateurs"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_livraison_versions_decideur" FOREIGN KEY ("decideur_id") REFERENCES "utilisateurs"("id") ON DELETE SET NULL
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_livraison_versions_livraison_numero"
      ON "livraison_versions" ("livraison_id", "numero_version")
    `);

    await queryRunner.query(`
      ALTER TABLE "messages"
        ADD COLUMN IF NOT EXISTS "livraison_id" uuid
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'FK_messages_livraison'
        ) THEN
          ALTER TABLE "messages"
            ADD CONSTRAINT "FK_messages_livraison"
            FOREIGN KEY ("livraison_id") REFERENCES "livraisons"("id") ON DELETE SET NULL;
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "idx_messages_livraison_date"
      ON "messages" ("livraison_id", "date_envoi")
      WHERE "livraison_id" IS NOT NULL
    `);

    // Migration non destructive des livraisons et historiques existants vers livraison_versions
    const livraisons = (await queryRunner.query(`
      SELECT
        l.id,
        l.fichier_url,
        l.pieces_jointes,
        l.lien_livrable,
        l.branche,
        l."commentaireLivraison" AS commentaire_livraison,
        l.statut::text AS statut,
        l.commentaire_correction,
        l.historique,
        l.date_livraison,
        l.date_derniere_soumission,
        l.date_validation,
        l.date_maj,
        c.etudiant_id,
        m.client_id
      FROM "livraisons" l
      JOIN "candidatures" c ON c.id = l.candidature_id
      JOIN "missions" m ON m.id = c.mission_id
    `)) as Array<{
      id: string;
      fichier_url: string | null;
      pieces_jointes: unknown;
      lien_livrable: string | null;
      branche: string | null;
      commentaire_livraison: string | null;
      statut: string;
      commentaire_correction: string | null;
      historique: Array<Record<string, unknown>> | null;
      date_livraison: string;
      date_derniere_soumission: string;
      date_validation: string | null;
      date_maj: string;
      etudiant_id: string;
      client_id: string;
    }>;

    for (const liv of livraisons) {
      const dejaVersionnee = (await queryRunner.query(
        `SELECT COUNT(*)::int AS total FROM "livraison_versions" WHERE "livraison_id" = $1`,
        [liv.id],
      )) as Array<{ total: number }>;

      if ((dejaVersionnee[0]?.total ?? 0) > 0) {
        continue;
      }

      const hist = Array.isArray(liv.historique) ? liv.historique : [];
      let numero = 0;
      let revisions = 0;

      for (const h of hist) {
        numero += 1;
        const lien = (h.lienLivrable as string | null | undefined) ?? null;
        const pieces = h.piecesJointes ?? null;
        const fichierUrl = (h.fichierUrl as string | null | undefined) ?? null;
        const plateforme = lien
          ? /gitlab\.com/i.test(lien)
            ? 'gitlab'
            : /github\.com/i.test(lien)
              ? 'github'
              : null
          : null;
        const methode =
          pieces && lien
            ? 'mixte'
            : pieces || fichierUrl
              ? 'fichiers'
              : lien
                ? 'depot'
                : null;
        const statutHist = String(h.statut ?? '');
        const statutVer =
          statutHist === 'validee'
            ? 'acceptee'
            : statutHist === 'correction_demandee' || h.commentaireCorrection
              ? 'correction_demandee'
              : 'soumise';
        if (statutVer === 'correction_demandee') {
          revisions += 1;
        }
        await queryRunner.query(
          `INSERT INTO "livraison_versions" (
            "livraison_id", "numero_version", "auteur_id", "methode",
            "fichier_url", "pieces_jointes", "lien_livrable", "plateforme",
            "branche", "commentaire_soumission", "statut", "date_soumission",
            "commentaire_correction", "decideur_id", "date_decision"
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
          [
            liv.id,
            numero,
            liv.etudiant_id,
            methode,
            fichierUrl,
            pieces ? JSON.stringify(pieces) : null,
            lien,
            plateforme,
            (h.branche as string | null | undefined) ?? null,
            (h.commentaireLivraison as string | null | undefined) ?? null,
            statutVer,
            h.dateDerniereSoumission ?? h.dateLivraison ?? liv.date_livraison,
            (h.commentaireCorrection as string | null | undefined) ?? null,
            statutVer === 'soumise' ? null : liv.client_id,
            statutVer === 'acceptee'
              ? h.dateValidation ?? h.dateArchive ?? liv.date_maj
              : statutVer === 'correction_demandee'
                ? h.dateArchive ?? liv.date_maj
                : null,
          ],
        );
      }

      const derniereEntreeHistorique = hist[hist.length - 1];
      const derniereCorrectionDejaArchivee =
        liv.statut === 'correction_demandee' &&
        derniereEntreeHistorique?.statut === 'correction_demandee';
      const lienCourant = liv.lien_livrable;
      const plateformeCourante = lienCourant
        ? /gitlab\.com/i.test(lienCourant)
          ? 'gitlab'
          : /github\.com/i.test(lienCourant)
            ? 'github'
            : null
        : null;

      if (
        liv.statut !== 'brouillon' &&
        !derniereCorrectionDejaArchivee
      ) {
        numero += 1;
        const lien = liv.lien_livrable;
        const pieces = liv.pieces_jointes;
        const fichierUrl = liv.fichier_url;
        const methode =
          pieces && lien
            ? 'mixte'
            : pieces || fichierUrl
              ? 'fichiers'
              : lien
                ? 'depot'
                : null;
        const statutVer =
          liv.statut === 'validee'
            ? 'acceptee'
            : liv.statut === 'correction_demandee'
              ? 'correction_demandee'
              : 'soumise';
        if (statutVer === 'correction_demandee') {
          revisions += 1;
        }
        await queryRunner.query(
          `INSERT INTO "livraison_versions" (
            "livraison_id", "numero_version", "auteur_id", "methode",
            "fichier_url", "pieces_jointes", "lien_livrable", "plateforme",
            "branche", "commentaire_soumission", "statut", "date_soumission",
            "commentaire_correction", "decideur_id", "date_decision"
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
          [
            liv.id,
            numero,
            liv.etudiant_id,
            methode,
            fichierUrl,
            pieces ? JSON.stringify(pieces) : null,
            lien,
            plateformeCourante,
            liv.branche,
            liv.commentaire_livraison,
            statutVer,
            liv.date_derniere_soumission ?? liv.date_livraison,
            liv.commentaire_correction,
            statutVer === 'soumise' ? null : liv.client_id,
            statutVer === 'acceptee'
              ? liv.date_validation ?? liv.date_maj
              : statutVer === 'correction_demandee'
                ? liv.date_maj
                : null,
          ],
        );
      }

      if (liv.statut !== 'brouillon') {
        await queryRunner.query(
          `UPDATE "livraisons"
           SET "plateforme" = $2,
               "numero_version_courante" = $3,
               "nombre_revisions" = $4
           WHERE "id" = $1`,
          [liv.id, plateformeCourante, numero, revisions],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_messages_livraison_date"`);
    await queryRunner.query(
      `ALTER TABLE "messages" DROP CONSTRAINT IF EXISTS "FK_messages_livraison"`,
    );
    await queryRunner.query(
      `ALTER TABLE "messages" DROP COLUMN IF EXISTS "livraison_id"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "uq_livraison_versions_livraison_numero"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "livraison_versions"`);
    await queryRunner.query(`
      ALTER TABLE "livraisons"
        DROP COLUMN IF EXISTS "brouillon_donnees",
        DROP COLUMN IF EXISTS "max_revisions",
        DROP COLUMN IF EXISTS "nombre_revisions",
        DROP COLUMN IF EXISTS "numero_version_courante",
        DROP COLUMN IF EXISTS "pieces_jointes_correction",
        DROP COLUMN IF EXISTS "plateforme"
    `);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."livraison_versions_statut_enum"`,
    );
  }
}
