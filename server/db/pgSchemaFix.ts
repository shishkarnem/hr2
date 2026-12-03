import { executeProTalkQuery, queryAllPg } from "./protalkDb";
import { ensureBlogSchemaPg } from "../services/blog/blogSchema";
import { ensureEcosystemFooterSeeded } from "../services/ecosystem/ecosystemFooterService";

/**
 * Ensures PostgreSQL BD ProTalk (hr3) has complete schemas for all tables,
 * zero duplicate bloat, proper UNIQUE indexes for ON CONFLICT upserts,
 * and synchronized identity/serial sequences.
 */
export async function ensurePgSchemaAndHygiene(): Promise<{
  alteredTables: string[];
  deduped: Record<string, number>;
  sequencesReset: string[];
}> {
  const alteredTables: string[] = [];
  const deduped: Record<string, number> = {};
  const sequencesReset: string[] = [];

  // 1. Add missing columns to skeleton tables & ensure crm_dialog_templates exists
  const ddlStatements: Array<{ name: string; sql: string }> = [
    {
      name: "company_members",
      sql: `ALTER TABLE IF EXISTS company_members
        ADD COLUMN IF NOT EXISTS company_id TEXT,
        ADD COLUMN IF NOT EXISTS employer_id TEXT,
        ADD COLUMN IF NOT EXISTS owner_employer_id TEXT,
        ADD COLUMN IF NOT EXISTS role TEXT,
        ADD COLUMN IF NOT EXISTS permissions_json TEXT,
        ADD COLUMN IF NOT EXISTS status TEXT,
        ADD COLUMN IF NOT EXISTS created_at TEXT,
        ADD COLUMN IF NOT EXISTS updated_at TEXT;`,
    },
    {
      name: "candidate_sessions",
      sql: `ALTER TABLE IF EXISTS candidate_sessions
        ADD COLUMN IF NOT EXISTS candidate_id TEXT,
        ADD COLUMN IF NOT EXISTS token TEXT,
        ADD COLUMN IF NOT EXISTS expires_at TEXT,
        ADD COLUMN IF NOT EXISTS created_at TEXT;`,
    },
    {
      name: "interviews",
      sql: `ALTER TABLE IF EXISTS interviews
        ADD COLUMN IF NOT EXISTS candidate_id TEXT,
        ADD COLUMN IF NOT EXISTS project_id TEXT,
        ADD COLUMN IF NOT EXISTS status TEXT,
        ADD COLUMN IF NOT EXISTS summary TEXT,
        ADD COLUMN IF NOT EXISTS score DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS created_at TEXT;`,
    },
    {
      name: "ai_jobs",
      sql: `ALTER TABLE IF EXISTS ai_jobs
        ADD COLUMN IF NOT EXISTS job_type TEXT,
        ADD COLUMN IF NOT EXISTS status TEXT,
        ADD COLUMN IF NOT EXISTS payload_json TEXT,
        ADD COLUMN IF NOT EXISTS result_json TEXT,
        ADD COLUMN IF NOT EXISTS error TEXT,
        ADD COLUMN IF NOT EXISTS created_at TEXT,
        ADD COLUMN IF NOT EXISTS updated_at TEXT;`,
    },
    {
      name: "payments",
      sql: `ALTER TABLE IF EXISTS payments
        ADD COLUMN IF NOT EXISTS employer_id TEXT,
        ADD COLUMN IF NOT EXISTS company_name TEXT,
        ADD COLUMN IF NOT EXISTS amount DOUBLE PRECISION,
        ADD COLUMN IF NOT EXISTS item_type TEXT,
        ADD COLUMN IF NOT EXISTS item_name TEXT,
        ADD COLUMN IF NOT EXISTS status TEXT,
        ADD COLUMN IF NOT EXISTS data_json TEXT,
        ADD COLUMN IF NOT EXISTS created_at TEXT;`,
    },
    {
      name: "landing_theme_presets",
      sql: `ALTER TABLE IF EXISTS landing_theme_presets
        ADD COLUMN IF NOT EXISTS employer_id TEXT,
        ADD COLUMN IF NOT EXISTS name TEXT,
        ADD COLUMN IF NOT EXISTS theme_json TEXT,
        ADD COLUMN IF NOT EXISTS created_at TEXT,
        ADD COLUMN IF NOT EXISTS updated_at TEXT;`,
    },
    {
      name: "mailing_logs",
      sql: `ALTER TABLE IF EXISTS mailing_logs
        ADD COLUMN IF NOT EXISTS recipient_id TEXT,
        ADD COLUMN IF NOT EXISTS type TEXT,
        ADD COLUMN IF NOT EXISTS status TEXT,
        ADD COLUMN IF NOT EXISTS meta_json TEXT,
        ADD COLUMN IF NOT EXISTS timestamp BIGINT,
        ADD COLUMN IF NOT EXISTS created_at TEXT;`,
    },
    {
      name: "crm_constructor_settings",
      sql: `ALTER TABLE IF EXISTS crm_constructor_settings
        ADD COLUMN IF NOT EXISTS employer_id TEXT,
        ADD COLUMN IF NOT EXISTS settings_json TEXT,
        ADD COLUMN IF NOT EXISTS updated_at TEXT;`,
    },
    {
      name: "crm_dialog_templates",
      sql: `CREATE TABLE IF NOT EXISTS crm_dialog_templates (
        id TEXT PRIMARY KEY,
        employer_id TEXT,
        templates_json TEXT,
        updated_at TEXT
      );`,
    },
    {
      name: "training_blocks_cols",
      sql: `ALTER TABLE IF EXISTS training_blocks
        ADD COLUMN IF NOT EXISTS block_key TEXT,
        ADD COLUMN IF NOT EXISTS content TEXT,
        ADD COLUMN IF NOT EXISTS materials_md TEXT,
        ADD COLUMN IF NOT EXISTS materials_links TEXT,
        ADD COLUMN IF NOT EXISTS materials_files TEXT,
        ADD COLUMN IF NOT EXISTS total_score BIGINT,
        ADD COLUMN IF NOT EXISTS anti_ai_enabled BIGINT DEFAULT 0,
        ADD COLUMN IF NOT EXISTS ai_generated_at TEXT;`,
    },
    {
      name: "training_stage_tests_cols",
      sql: `ALTER TABLE IF EXISTS training_stage_tests
        ADD COLUMN IF NOT EXISTS questions TEXT,
        ADD COLUMN IF NOT EXISTS passing_score BIGINT,
        ADD COLUMN IF NOT EXISTS pass_score BIGINT,
        ADD COLUMN IF NOT EXISTS questions_json TEXT,
        ADD COLUMN IF NOT EXISTS anti_ai_enabled BIGINT DEFAULT 0,
        ADD COLUMN IF NOT EXISTS status TEXT;`,
    },
    {
      name: "projects_alias_cols",
      sql: `ALTER TABLE IF EXISTS projects
        ADD COLUMN IF NOT EXISTS training_prof_text TEXT,
        ADD COLUMN IF NOT EXISTS training_professional_text TEXT,
        ADD COLUMN IF NOT EXISTS training_system_text TEXT,
        ADD COLUMN IF NOT EXISTS training_systems_text TEXT,
        ADD COLUMN IF NOT EXISTS training_intro_text TEXT,
        ADD COLUMN IF NOT EXISTS training_product_text TEXT,
        ADD COLUMN IF NOT EXISTS training_wiki_text TEXT,
        ADD COLUMN IF NOT EXISTS training_regulations_text TEXT,
        ADD COLUMN IF NOT EXISTS max_interviews BIGINT,
        ADD COLUMN IF NOT EXISTS interview_limit BIGINT,
        ADD COLUMN IF NOT EXISTS max_trainings BIGINT,
        ADD COLUMN IF NOT EXISTS training_limit BIGINT,
        ADD COLUMN IF NOT EXISTS role_slug TEXT,
        ADD COLUMN IF NOT EXISTS responsible_employer_id TEXT,
        ADD COLUMN IF NOT EXISTS responsible_employer_ids TEXT;`,
    },
    {
      name: "employers_alias_cols",
      sql: `ALTER TABLE IF EXISTS employers
        ADD COLUMN IF NOT EXISTS contact_name TEXT,
        ADD COLUMN IF NOT EXISTS contact_email TEXT,
        ADD COLUMN IF NOT EXISTS contact_phone TEXT,
        ADD COLUMN IF NOT EXISTS contact_telegram TEXT,
        ADD COLUMN IF NOT EXISTS telegram_username TEXT,
        ADD COLUMN IF NOT EXISTS telegram_chat_id TEXT,
        ADD COLUMN IF NOT EXISTS notifications_config TEXT;`,
    },
    {
      name: "employers_telegram_chat_id_text",
      sql: `DO $$ BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'employers'
            AND column_name = 'telegram_chat_id'
            AND data_type <> 'text'
        ) THEN
          ALTER TABLE employers ALTER COLUMN telegram_chat_id TYPE TEXT USING telegram_chat_id::TEXT;
        END IF;
      END $$;`,
    },
    {
      name: "file_storage_alias_cols",
      sql: `ALTER TABLE IF EXISTS file_storage
        ADD COLUMN IF NOT EXISTS name TEXT,
        ADD COLUMN IF NOT EXISTS filename TEXT,
        ADD COLUMN IF NOT EXISTS original_url TEXT,
        ADD COLUMN IF NOT EXISTS url TEXT,
        ADD COLUMN IF NOT EXISTS file_size BIGINT,
        ADD COLUMN IF NOT EXISTS size_bytes BIGINT,
        ADD COLUMN IF NOT EXISTS preserve_alpha BOOLEAN DEFAULT FALSE;`,
    },
    {
      name: "companies_alias_cols",
      sql: `ALTER TABLE IF EXISTS companies
        ADD COLUMN IF NOT EXISTS owner_employer_id TEXT,
        ADD COLUMN IF NOT EXISTS employer_id TEXT,
        ADD COLUMN IF NOT EXISTS description_text TEXT,
        ADD COLUMN IF NOT EXISTS description TEXT,
        ADD COLUMN IF NOT EXISTS sites TEXT,
        ADD COLUMN IF NOT EXISTS website TEXT,
        ADD COLUMN IF NOT EXISTS legacy_slug TEXT,
        ADD COLUMN IF NOT EXISTS allslug TEXT;`,
    },
    {
      name: "system_settings",
      sql: `CREATE TABLE IF NOT EXISTS system_settings (
        key TEXT PRIMARY KEY,
        value TEXT,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );`,
    },
    {
      name: "telegram_bot_config",
      sql: `CREATE TABLE IF NOT EXISTS telegram_bot_config (
        id TEXT PRIMARY KEY,
        config_json TEXT,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );`,
    },
    {
      name: "candidates_notifications_col",
      sql: `ALTER TABLE IF EXISTS candidates
        ADD COLUMN IF NOT EXISTS notifications_config TEXT;`,
    },
    {
      name: "push_subscriptions",
      sql: `CREATE TABLE IF NOT EXISTS push_subscriptions (
        id TEXT PRIMARY KEY,
        owner_type TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        owner_public_id TEXT,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent TEXT,
        device_label TEXT,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );`,
    },
    {
      name: "telegram_notification_dedup",
      sql: `CREATE TABLE IF NOT EXISTS telegram_notification_dedup (
        dedup_key TEXT PRIMARY KEY,
        project_id TEXT,
        event_key TEXT,
        chat_id TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );`,
    },
    {
      name: "ecosystem_products",
      sql: `CREATE TABLE IF NOT EXISTS ecosystem_products (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        is_support BOOLEAN DEFAULT FALSE,
        is_active BOOLEAN DEFAULT TRUE,
        sort_order INTEGER DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );`,
    },
    {
      name: "employer_decision_templates",
      sql: `CREATE TABLE IF NOT EXISTS employer_decision_templates (
        id TEXT PRIMARY KEY,
        employer_id TEXT NOT NULL,
        decision_type TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        is_default BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );`,
    },
    {
      name: "employer_decision_template_state",
      sql: `CREATE TABLE IF NOT EXISTS employer_decision_template_state (
        employer_id TEXT NOT NULL,
        decision_type TEXT NOT NULL,
        last_template_id TEXT,
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        PRIMARY KEY (employer_id, decision_type)
      );`,
    },
    {
      name: "idx_employer_decision_templates_emp_type",
      sql: `CREATE INDEX IF NOT EXISTS idx_emp_dec_tpl_emp_type ON employer_decision_templates (employer_id, decision_type);`,
    },
    {
      name: "admin_mailings",
      sql: `CREATE TABLE IF NOT EXISTS admin_mailings (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        body_md TEXT NOT NULL,
        image_url TEXT,
        button_text TEXT,
        button_url TEXT,
        audience_type TEXT NOT NULL DEFAULT 'employers',
        selected_recipients_json TEXT DEFAULT '[]',
        send_in_app INTEGER DEFAULT 1,
        send_push INTEGER DEFAULT 1,
        send_telegram INTEGER DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'draft',
        total_targets INTEGER DEFAULT 0,
        in_app_sent INTEGER DEFAULT 0,
        push_sent INTEGER DEFAULT 0,
        telegram_sent INTEGER DEFAULT 0,
        telegram_failed INTEGER DEFAULT 0,
        telegram_skipped INTEGER DEFAULT 0,
        created_by_id TEXT,
        created_by_email TEXT,
        sent_at TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );`,
    },
    {
      name: "company_requisites",
      sql: `CREATE TABLE IF NOT EXISTS company_requisites (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        title TEXT NOT NULL,
        legal_form TEXT DEFAULT 'ООО',
        full_name TEXT DEFAULT '',
        short_name TEXT DEFAULT '',
        inn TEXT DEFAULT '',
        kpp TEXT DEFAULT '',
        ogrn TEXT DEFAULT '',
        legal_address TEXT DEFAULT '',
        actual_address TEXT DEFAULT '',
        bank_name TEXT DEFAULT '',
        bik TEXT DEFAULT '',
        corr_account TEXT DEFAULT '',
        checking_account TEXT DEFAULT '',
        signer_fio TEXT DEFAULT '',
        signer_position TEXT DEFAULT 'Генеральный директор',
        acting_basis TEXT DEFAULT 'Устав',
        phone TEXT DEFAULT '',
        email TEXT DEFAULT '',
        website TEXT DEFAULT '',
        seal_url TEXT DEFAULT '',
        signature_url TEXT DEFAULT '',
        logo_url TEXT DEFAULT '',
        is_default BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );`,
    },
    {
      name: "company_contract_signatures",
      sql: `CREATE TABLE IF NOT EXISTS company_contract_signatures (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        kind TEXT NOT NULL DEFAULT 'signature',
        title TEXT NOT NULL,
        image_url TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );`,
    },
    {
      name: "company_contract_templates",
      sql: `CREATE TABLE IF NOT EXISTS company_contract_templates (
        id TEXT PRIMARY KEY,
        public_id TEXT NOT NULL,
        company_id TEXT NOT NULL,
        requisite_id TEXT,
        contract_type TEXT NOT NULL DEFAULT 'gph',
        title TEXT NOT NULL,
        description TEXT DEFAULT '',
        content_json TEXT DEFAULT '',
        content_html TEXT DEFAULT '',
        header_html TEXT DEFAULT '',
        footer_html TEXT DEFAULT '',
        page_settings_json TEXT DEFAULT '',
        available_for_candidates BOOLEAN DEFAULT TRUE,
        require_on_certificate BOOLEAN DEFAULT FALSE,
        status TEXT DEFAULT 'active',
        version INTEGER DEFAULT 1,
        last_pdf_url TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );`,
    },
    {
      name: "candidate_contracts",
      sql: `CREATE TABLE IF NOT EXISTS candidate_contracts (
        id TEXT PRIMARY KEY,
        contract_number TEXT NOT NULL,
        company_id TEXT NOT NULL,
        project_id TEXT,
        candidate_id TEXT NOT NULL,
        template_id TEXT NOT NULL,
        template_version INTEGER DEFAULT 1,
        contract_type TEXT NOT NULL DEFAULT 'gph',
        template_title TEXT DEFAULT '',
        filled_fields_json TEXT DEFAULT '{}',
        rendered_html TEXT DEFAULT '',
        candidate_signature_url TEXT DEFAULT '',
        pdf_url TEXT DEFAULT '',
        status TEXT DEFAULT 'signed_by_candidate',
        employer_comment TEXT DEFAULT '',
        signed_at TIMESTAMPTZ DEFAULT NOW(),
        sign_meta_json TEXT DEFAULT '{}',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );`,
    },
  ];

  for (const item of ddlStatements) {
    try {
      await executeProTalkQuery(item.sql);
      alteredTables.push(item.name);
    } catch (err: any) {
      console.warn(`[PG Schema Fix] DDL notice (${item.name}):`, err?.message);
    }
  }

  try {
    await executeProTalkQuery(
      `UPDATE projects SET responsible_employer_id = employer_id WHERE (responsible_employer_id IS NULL OR TRIM(responsible_employer_id) = '') AND employer_id IS NOT NULL AND TRIM(employer_id) != '';`
    );
    await executeProTalkQuery(
      `UPDATE projects SET responsible_employer_ids = json_build_array(COALESCE(NULLIF(TRIM(responsible_employer_id), ''), TRIM(employer_id)))::TEXT
       WHERE (responsible_employer_ids IS NULL OR TRIM(responsible_employer_ids) = '' OR TRIM(responsible_employer_ids) = '[]')
         AND COALESCE(NULLIF(TRIM(responsible_employer_id), ''), TRIM(employer_id)) IS NOT NULL
         AND COALESCE(NULLIF(TRIM(responsible_employer_id), ''), TRIM(employer_id)) != '';`
    );
  } catch (err: any) {
    console.warn("[PG Schema Fix] Backfill responsible_employer_id notice:", err?.message);
  }

  // 2. Deduplicate rows & create UNIQUE indexes so ON CONFLICT works natively in PG
  const dedupeTasks: Array<{ table: string; sql: string; indexSql: string }> = [
    {
      table: "transaction_telegram_notifications",
      sql: `DELETE FROM transaction_telegram_notifications a
            USING transaction_telegram_notifications b
            WHERE a.id < b.id AND a.transaction_id = b.transaction_id;`,
      indexSql: `CREATE UNIQUE INDEX IF NOT EXISTS uq_tx_tg_notif_tx_id ON transaction_telegram_notifications (transaction_id);`,
    },
    {
      table: "candidate_scores",
      sql: `DELETE FROM candidate_scores a
            USING candidate_scores b
            WHERE a.ctid < b.ctid AND a.candidate_id = b.candidate_id;`,
      indexSql: `CREATE UNIQUE INDEX IF NOT EXISTS uq_candidate_scores_cid ON candidate_scores (candidate_id);`,
    },
    {
      table: "candidate_checklist_answers_v2",
      sql: `DELETE FROM candidate_checklist_answers_v2 a
            USING candidate_checklist_answers_v2 b
            WHERE a.ctid < b.ctid AND a.candidate_id = b.candidate_id AND COALESCE(a.project_id, '') = COALESCE(b.project_id, '');`,
      indexSql: `CREATE UNIQUE INDEX IF NOT EXISTS uq_cand_chk_v2_cid_pid ON candidate_checklist_answers_v2 (candidate_id, project_id);`,
    },
    {
      table: "candidate_situations_answers_v2",
      sql: `DELETE FROM candidate_situations_answers_v2 a
            USING candidate_situations_answers_v2 b
            WHERE a.ctid < b.ctid AND a.candidate_id = b.candidate_id AND COALESCE(a.project_id, '') = COALESCE(b.project_id, '');`,
      indexSql: `CREATE UNIQUE INDEX IF NOT EXISTS uq_cand_sit_v2_cid_pid ON candidate_situations_answers_v2 (candidate_id, project_id);`,
    },
    {
      table: "candidate_stage_progress",
      sql: `DELETE FROM candidate_stage_progress a
            USING candidate_stage_progress b
            WHERE (COALESCE(a.best_score, 0) < COALESCE(b.best_score, 0)
               OR (COALESCE(a.best_score, 0) = COALESCE(b.best_score, 0) AND a.ctid < b.ctid))
              AND a.candidate_id = b.candidate_id AND a.stage = b.stage;`,
      indexSql: `CREATE UNIQUE INDEX IF NOT EXISTS uq_cand_stage_prog_cid_stg ON candidate_stage_progress (candidate_id, stage);`,
    },
    {
      table: "notification_reads",
      sql: `DELETE FROM notification_reads a
            USING notification_reads b
            WHERE a.ctid < b.ctid AND a.item_id = b.item_id AND a.user_id = b.user_id;`,
      indexSql: `CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_reads_item_user ON notification_reads (item_id, user_id);`,
    },
    {
      table: "training_stage_tests",
      sql: `DELETE FROM training_stage_tests a
            USING training_stage_tests b
            WHERE a.ctid < b.ctid AND a.project_id = b.project_id AND a.stage = b.stage;`,
      indexSql: `CREATE UNIQUE INDEX IF NOT EXISTS uq_training_stage_tests_proj_stg ON training_stage_tests (project_id, stage);`,
    },
    {
      table: "employer_tour_state",
      sql: `DELETE FROM employer_tour_state a
            USING employer_tour_state b
            WHERE a.ctid < b.ctid AND COALESCE(a.user_id, '') = COALESCE(b.user_id, '') AND a.section = b.section;`,
      indexSql: `CREATE INDEX IF NOT EXISTS idx_employer_tour_user_sec ON employer_tour_state (user_id, section);`,
    },
    {
      table: "training_blocks",
      sql: `DELETE FROM training_blocks WHERE id IS NULL;`,
      indexSql: `CREATE INDEX IF NOT EXISTS idx_training_blocks_proj_stg ON training_blocks (project_id, stage);`,
    },
    {
      table: "interview_blocks",
      sql: `DELETE FROM interview_blocks WHERE id IS NULL;`,
      indexSql: `CREATE INDEX IF NOT EXISTS idx_interview_blocks_proj_kind ON interview_blocks (project_id, kind);`,
    },
  ];

  for (const task of dedupeTasks) {
    try {
      const delRes = await executeProTalkQuery(task.sql);
      deduped[task.table] = delRes.rowCount || 0;
      await executeProTalkQuery(task.indexSql);
    } catch (err: any) {
      console.warn(`[PG Schema Fix] Dedupe/index notice (${task.table}):`, err?.message);
    }
  }

  // 2b. Install idempotent BEFORE INSERT OR UPDATE PostgreSQL triggers mirroring dual/legacy columns
  await ensureColumnSyncTriggersPg();

  // 2c. Reclaim bloated heap/index pages in transaction_telegram_notifications if > 512 KB
  await compactTransactionTelegramNotificationsPg(false);

  // 3. Ensure system_settings unique key & app_version
  try {
    await executeProTalkQuery(`
      DELETE FROM system_settings a USING system_settings b WHERE a.ctid < b.ctid AND a.key = b.key;
      CREATE UNIQUE INDEX IF NOT EXISTS uq_system_settings_key ON system_settings (key);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_protalk_prompts_key ON protalk_prompts (prompt_key);
      CREATE UNIQUE INDEX IF NOT EXISTS uq_rate_limits_key ON rate_limits (key);
    `);
    await ensureEcosystemFooterSeeded().catch(() => {});
  } catch {}

  // 4. Synchronize identity / serial sequences across numeric-id PG tables
  const seqTables = [
    "file_storage",
    "file_folders",
    "logs",
    "transaction_telegram_notifications",
    "candidate_checklist_answers_v2",
    "candidate_scores",
    "candidate_situations_answers_v2",
    "candidate_stage_progress",
    "crm_constructor_settings",
    "notification_reads",
  ];
  for (const tbl of seqTables) {
    try {
      await executeProTalkQuery(
        `DO $$
         DECLARE
           max_id BIGINT;
           seq_name TEXT;
         BEGIN
           SELECT COALESCE(MAX(id), 0) INTO max_id FROM "${tbl}";
           seq_name := pg_get_serial_sequence('"${tbl}"', 'id');
           IF seq_name IS NOT NULL THEN
             PERFORM setval(seq_name, GREATEST(max_id, 1), true);
           ELSE
             BEGIN
               EXECUTE 'ALTER TABLE "${tbl}" ALTER COLUMN id RESTART WITH ' || (max_id + 1);
             EXCEPTION WHEN others THEN
               NULL;
             END;
           END IF;
         END $$;`
      );
      sequencesReset.push(tbl);
    } catch (err: any) {
      console.warn(`[PG Schema Fix] Sequence reset notice (${tbl}):`, err?.message);
    }
  }

  // 5. Fix corrupted UTF-8 company names / role names and keep candidate role_name synced with live project role_name
  try {
    await executeProTalkQuery(
      `UPDATE companies SET name = 'ООО РобоРекрут Инжиниринг' WHERE public_id = '300004' AND name = 'ООО РобоРекру Инжиниринг';`
    );
    await executeProTalkQuery(
      `UPDATE projects SET company_name = 'РентРОП' WHERE company_public_id = '300047' AND (company_name LIKE '%\uFFFD%' OR company_name != 'РентРОП');`
    );
    await executeProTalkQuery(
      `UPDATE projects SET role_name = TRIM(role_name) WHERE role_name IS NOT NULL AND role_name != TRIM(role_name);`
    );
    await executeProTalkQuery(
      `UPDATE candidates c
       SET role_name = TRIM(p.role_name),
           updated_at = NOW()
       FROM projects p
       WHERE (c.project_id = p.id OR c.project_id = CAST(p.public_id AS TEXT))
         AND p.role_name IS NOT NULL
         AND TRIM(p.role_name) != ''
         AND COALESCE(c.role_name, '') != TRIM(p.role_name);`
    );
    await executeProTalkQuery(
      `UPDATE employers
       SET role = 'super_admin',
           updated_at = NOW()
       WHERE (CAST(public_id AS TEXT) = '100007'
              OR id = 'b5396cf9-9cd0-4614-a60d-ff77bae24ed5'
              OR LOWER(COALESCE(email, '')) = 'shishkarnem@gmail.com'
              OR LOWER(COALESCE(contact_email, '')) = 'shishkarnem@gmail.com')
         AND LOWER(COALESCE(role, '')) NOT IN ('super_admin', 'super-admin', 'superadmin');`
    );
    await executeProTalkQuery(`
      ALTER TABLE IF EXISTS transactions ALTER COLUMN created_at SET DEFAULT NOW();
      ALTER TABLE IF EXISTS employers ALTER COLUMN created_at SET DEFAULT NOW();
      ALTER TABLE IF EXISTS wallets ALTER COLUMN created_at SET DEFAULT NOW();
      ALTER TABLE IF EXISTS notifications ALTER COLUMN created_at SET DEFAULT NOW();
      ALTER TABLE IF EXISTS payment_history ALTER COLUMN created_at SET DEFAULT NOW();
    `);
    await executeProTalkQuery(`
      INSERT INTO notification_reads (item_id, user_id, read_at)
      SELECT 'tx_' || t.id, COALESCE(w.employer_id, t.ref_id), NOW()
      FROM transactions t
      LEFT JOIN wallets w ON w.id = t.wallet_id
      WHERE (t.created_at IS NULL OR (LOWER(COALESCE(t.type_balance, t.type, '')) = 'start' AND t.created_at < NOW() - INTERVAL '2 hours'))
        AND COALESCE(w.employer_id, t.ref_id) IS NOT NULL
      ON CONFLICT (item_id, user_id) DO NOTHING;
    `);
    await executeProTalkQuery(`
      UPDATE transactions t
      SET created_at = COALESCE(
        (SELECT e.created_at::timestamptz FROM wallets w JOIN employers e ON e.id = w.employer_id WHERE w.id = t.wallet_id AND e.created_at IS NOT NULL LIMIT 1),
        (SELECT MIN(t2.created_at) - INTERVAL '10 minutes' FROM transactions t2 WHERE t2.wallet_id = t.wallet_id AND t2.created_at IS NOT NULL),
        NOW() - INTERVAL '30 days'
      )
      WHERE t.created_at IS NULL;
    `);
    await executeProTalkQuery(`
      UPDATE employers e
      SET created_at = COALESCE(
        (SELECT MIN(t.created_at)::text FROM transactions t JOIN wallets w ON w.id = t.wallet_id WHERE w.employer_id = e.id AND t.created_at IS NOT NULL),
        e.updated_at::text,
        (NOW() - INTERVAL '30 days')::text
      )
      WHERE e.created_at IS NULL;
    `);
  } catch {}

  // 6. Seed/upgrade RRreview bots & structured training_summary_evaluation prompts in protalk_prompts
  try {
    await executeProTalkQuery(
      `INSERT INTO protalk_bots (id, system_name, bot_id, bot_name, model_type, model_alias, bot_token, api_url, temperature, is_active, user_prefix, created_at, updated_at)
       VALUES ($1, $2, 66337, $3, $4, $5, 'kEL1nRZp330QvUrG1KenhRQ2JIynkWLs', 'https://ai.pro-talk.ru/v1/chat/completions', 0.1, 1, '{id}_RRreview', NOW(), NOW())
       ON CONFLICT (id) DO UPDATE SET
         system_name = EXCLUDED.system_name,
         model_type = EXCLUDED.model_type,
         model_alias = EXCLUDED.model_alias,
         user_prefix = EXCLUDED.user_prefix,
         is_active = 1,
         updated_at = NOW();`,
      ["pt-19", "training_review", "ProTalk Training Summary Review Bot", "training_review", "rr_review"]
    );
    await executeProTalkQuery(
      `INSERT INTO protalk_bots (id, system_name, bot_id, bot_name, model_type, model_alias, bot_token, api_url, temperature, is_active, user_prefix, created_at, updated_at)
       VALUES ($1, $2, 67370, $3, $4, $5, 'XQD2bU7dIwQu9T4TpygQEpZYZrIx81hY', 'https://ai.pro-talk.ru/v1/chat/completions', 0.1, 1, '{id}_RRreview', NOW(), NOW())
       ON CONFLICT (id) DO UPDATE SET
         system_name = EXCLUDED.system_name,
         model_type = EXCLUDED.model_type,
         model_alias = EXCLUDED.model_alias,
         user_prefix = EXCLUDED.user_prefix,
         is_active = 1,
         updated_at = NOW();`,
      ["pt-promax-19", "training_review_promax", "ProMax Training Summary Review Bot", "training_review_promax", "promax_review"]
    );

    const baseSysPrompt = `Ты — главный HR-эксперт и куратор корпоративного обучения платформы «Робот Рекрутер».
На основании переданных саммари и баллов по ВСЕМ этапам собеседования (Скрининг резюме, Чек-лист / Анкета, Ролевые ситуации, Общая оценка интервью) и ВСЕМ этапам обучения (Профессия, Продукт, Система) сформируй подробный, развёрнутый итоговый отчёт для руководителя.
Опирайся строго на предоставленные факты и саммари этапов без домыслов и без капслока.
Верни строго валидный JSON без пояснительного текста вокруг:
{
  "score": 0..100,
  "data_completeness": 0..100,
  "verdict": "Краткий вердикт",
  "summary": "Развёрнутый связный общий вывод по резюме, этапам интервью и обучению (4-6 предложений с конкретными фактами)",
  "interview_summary": {
    "score": 0..100,
    "verdict": "Краткий итог интервью",
    "summary": "Подробный разбор этапов отбора: резюме, анкета и ролевые ситуации (2-3 предложения)"
  },
  "stage_breakdown": [
    {"key": "resume", "title": "Скрининг резюме", "score": 0..100, "status": "статус этапа", "summary": "Подробный вывод по резюме (2-3 предложения)", "strengths": ["..."], "gaps": ["..."]},
    {"key": "checklist", "title": "Чек-лист / Анкета", "score": 0..100, "status": "статус этапа", "summary": "Подробный вывод по анкете (2-3 предложения)", "strengths": ["..."], "gaps": ["..."]},
    {"key": "situations", "title": "Ролевые ситуации", "score": 0..100, "status": "статус этапа", "summary": "Подробный вывод по кейсам (2-3 предложения)", "strengths": ["..."], "gaps": ["..."]},
    {"key": "professional", "title": "Обучение: Профессия", "score": 0..100, "status": "пройден", "summary": "Подробный вывод по модулю Профессия (2-3 предложения)", "strengths": ["..."], "gaps": ["..."]},
    {"key": "product", "title": "Обучение: Продукт", "score": 0..100, "status": "пройден", "summary": "Подробный вывод по модулю Продукт (2-3 предложения)", "strengths": ["..."], "gaps": ["..."]},
    {"key": "system", "title": "Обучение: Система", "score": 0..100, "status": "пройден", "summary": "Подробный вывод по модулю Система (2-3 предложения)", "strengths": ["..."], "gaps": ["..."]}
  ],
  "completed_stages": ["Резюме", "Чек-лист", "Ситуации", "Профессия", "Продукт", "Система"],
  "missing_stages": [],
  "mastered_topics": ["Ключевые подтверждённые сильные компетенции и темы (4-6 пунктов)"],
  "weak_topics": ["Зоны внимания, пробелы из резюме/интервью и темы для усиления (3-5 пунктов)"],
  "risks": [{"title": "Название риска", "evidence": "Основание из саммари этапов", "severity": "low|medium|high"}],
  "red_flags": [{"title": "Критичный момент при наличии", "evidence": "Основание"}],
  "revision_plan": ["Конкретный шаг адаптации или проверки на первую неделю 1"],
  "readiness": "Развёрнутая оценка практической готовности к самостоятельной работе на должности",
  "recommendation": "Чёткая управленческая рекомендация для руководителя по выводу и адаптации"
}`;
    const baseUserTpl = `Ты — ведущий HR-эксперт платформы «Робот Рекрутер». Проанализируй ВСЕ этапы кандидата (и резюме/интервью, и корпоративное обучение) и сформируй развёрнутый итоговый отчёт для руководителя.

Кандидат: {{candidate_name}}
Должность: {{role_name}}
Компания: {{company_name}}

Саммари этапов интервью:
{{interview_summaries}}

Саммари этапов обучения:
{{training_summaries}}

Обязательные требования к ответу:
- Подробно разбери и резюме, и анкету, и ролевые ситуации, и все 3 этапа обучения (Профессия, Продукт, Система).
- В поле "summary" дай связный общий вывод на 4–6 предложений с фактами из интервью и обучения.
- Обязательно заполни "interview_summary" и массив "stage_breakdown" со всеми 6 ключами: "resume", "checklist", "situations", "professional", "product", "system".
- Без капслока, строго валидный JSON без пояснительного текста вокруг:
{
  "score": 0..100,
  "data_completeness": 100,
  "verdict": "Краткий вердикт",
  "summary": "Развёрнутый общий вывод по резюме, этапам интервью и обучению (4-6 предложений)",
  "interview_summary": {
    "score": {{overall_score}},
    "verdict": "Краткий итог интервью",
    "summary": "Подробное саммари по резюме, анкете и ролевым ситуациям (2-3 предложения)"
  },
  "stage_breakdown": [
    {"key": "resume", "title": "Скрининг резюме", "score": {{resume_score}}, "status": "статус", "summary": "Подробный разбор резюме (2-3 предложения)", "strengths": ["..."], "gaps": ["..."]},
    {"key": "checklist", "title": "Чек-лист / Анкета", "score": {{checklist_score}}, "status": "статус", "summary": "Подробный разбор анкеты", "strengths": ["..."], "gaps": ["..."]},
    {"key": "situations", "title": "Ролевые ситуации", "score": {{situations_score}}, "status": "статус", "summary": "Подробный разбор ситуаций", "strengths": ["..."], "gaps": ["..."]},
    {"key": "professional", "title": "Обучение: Профессия", "score": {{prof_score}}, "status": "пройден", "summary": "Подробный разбор этапа Профессия", "strengths": ["..."], "gaps": ["..."]},
    {"key": "product", "title": "Обучение: Продукт", "score": {{prod_score}}, "status": "пройден", "summary": "Подробный разбор этапа Продукт", "strengths": ["..."], "gaps": ["..."]},
    {"key": "system", "title": "Обучение: Система", "score": {{sys_score}}, "status": "пройден", "summary": "Подробный разбор этапа Система", "strengths": ["..."], "gaps": ["..."]}
  ],
  "completed_stages": ["Резюме", "Чек-лист", "Ситуации", "Профессия", "Продукт", "Система"],
  "missing_stages": [],
  "mastered_topics": ["Подтверждённые сильные стороны (4-6 пунктов)"],
  "weak_topics": ["Зоны внимания и вопросы на проверку (3-5 пунктов)"],
  "risks": [{"title": "Риск", "evidence": "Факт из саммари", "severity": "low|medium|high"}],
  "red_flags": [],
  "revision_plan": ["Шаг плана адаптации на первую неделю"],
  "readiness": "Оценка готовности к самостоятельной работе",
  "recommendation": "Чёткая рекомендация для руководителя"
}`;

    const promaxSysPrompt = `Ты — главный эксперт-куратор ProMax по оценке и корпоративному обучению персонала.
На основании саммари всех этапов интервью (Резюме, Чек-лист, Ситуации, Общая оценка) и всех этапов обучения (Профессия, Продукт, Система) сформируй глубокое, подробное итоговое заключение для руководителя по всем 6 этапам.
Используй только факты из саммари этапов, без капслока и воды.
Верни строго валидный JSON:
{
  "score": 0..100,
  "data_completeness": 0..100,
  "verdict": "Экспертный вердикт",
  "summary": "Глубокий аналитический итог по кандидату за все этапы резюме, интервью и обучения (5-7 предложений)",
  "interview_summary": {
    "score": 0..100,
    "verdict": "Итог отбора",
    "summary": "Подробный аналитический вывод по резюме, анкете и ролевым ситуациям"
  },
  "stage_breakdown": [
    {"key": "resume", "title": "Скрининг резюме", "score": 0..100, "status": "статус", "summary": "Детальный разбор резюме", "strengths": ["..."], "gaps": ["..."]},
    {"key": "checklist", "title": "Чек-лист / Анкета", "score": 0..100, "status": "статус", "summary": "Детальный разбор анкеты", "strengths": ["..."], "gaps": ["..."]},
    {"key": "situations", "title": "Ролевые ситуации", "score": 0..100, "status": "статус", "summary": "Детальный разбор кейсов", "strengths": ["..."], "gaps": ["..."]},
    {"key": "professional", "title": "Обучение: Профессия", "score": 0..100, "status": "пройден", "summary": "Детальный разбор модуля Профессия", "strengths": ["..."], "gaps": ["..."]},
    {"key": "product", "title": "Обучение: Продукт", "score": 0..100, "status": "пройден", "summary": "Детальный разбор модуля Продукт", "strengths": ["..."], "gaps": ["..."]},
    {"key": "system", "title": "Обучение: Система", "score": 0..100, "status": "пройден", "summary": "Детальный разбор модуля Система", "strengths": ["..."], "gaps": ["..."]}
  ],
  "completed_stages": ["Резюме", "Чек-лист", "Ситуации", "Профессия", "Продукт", "Система"],
  "missing_stages": [],
  "mastered_topics": ["Подтверждённые сильные компетенции"],
  "weak_topics": ["Зоны внимания и темы, требующие наставничества на старте"],
  "risks": [{"title": "Риск", "evidence": "Факт из саммари", "severity": "low|medium|high"}],
  "red_flags": [{"title": "Особое внимание при наличии", "evidence": "Факт"}],
  "revision_plan": ["Шаг плана ввода в должность 1"],
  "readiness": "Готовность к самостоятельному выполнению KPI",
  "recommendation": "Итоговая управленческая рекомендация по найму и адаптации"
}`;

    await executeProTalkQuery(
      `INSERT INTO protalk_prompts (id, prompt_key, prompt_name, bot_id, system_prompt, user_prompt_template, is_active, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 1, NOW())
       ON CONFLICT (prompt_key) DO UPDATE SET
         bot_id = CASE WHEN COALESCE(protalk_prompts.bot_id, '') IN ('', 'pt-13') THEN EXCLUDED.bot_id ELSE protalk_prompts.bot_id END,
         system_prompt = CASE WHEN COALESCE(protalk_prompts.system_prompt, '') NOT LIKE '%stage_breakdown%' THEN EXCLUDED.system_prompt ELSE protalk_prompts.system_prompt END,
         user_prompt_template = CASE WHEN COALESCE(protalk_prompts.user_prompt_template, '') NOT LIKE '%stage_breakdown%' THEN EXCLUDED.user_prompt_template ELSE protalk_prompts.user_prompt_template END,
         updated_at = NOW();`,
      ["p-train-sum-1", "training_summary_evaluation", "Итоговое резюме по прохождению обучения кандидатом", "pt-19", baseSysPrompt, baseUserTpl]
    );
    await executeProTalkQuery(
      `INSERT INTO protalk_prompts (id, prompt_key, prompt_name, bot_id, system_prompt, user_prompt_template, is_active, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, 1, NOW())
       ON CONFLICT (prompt_key) DO UPDATE SET
         bot_id = CASE WHEN COALESCE(protalk_prompts.bot_id, '') IN ('', 'pt-promax-13') THEN EXCLUDED.bot_id ELSE protalk_prompts.bot_id END,
         system_prompt = CASE WHEN COALESCE(protalk_prompts.system_prompt, '') NOT LIKE '%stage_breakdown%' THEN EXCLUDED.system_prompt ELSE protalk_prompts.system_prompt END,
         user_prompt_template = CASE WHEN COALESCE(protalk_prompts.user_prompt_template, '') NOT LIKE '%stage_breakdown%' THEN EXCLUDED.user_prompt_template ELSE protalk_prompts.user_prompt_template END,
         updated_at = NOW();`,
      ["p-train-sum-2", "training_summary_evaluation_promax", "ProMax Итоговое резюме по прохождению обучения кандидатом", "pt-promax-19", promaxSysPrompt, baseUserTpl]
    );
  } catch (pErr: any) {
    console.warn("[PG Schema Fix] training_summary_evaluation prompt seed notice:", pErr?.message);
  }

  try {
    await ensureBlogSchemaPg(true);
    alteredTables.push("posts_rss_and_pins");
  } catch (bErr: any) {
    console.warn("[PG Schema Fix] Blog schema notice:", bErr?.message);
  }

  const checkTables = await queryAllPg<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;`
  );
  console.log(
    `[PG Schema Fix] Completed on ${checkTables.length} PG tables. Altered: ${alteredTables.length}, Sequences synced: ${sequencesReset.length}, Deduped:`,
    deduped
  );

  return { alteredTables, deduped, sequencesReset };
}

export async function ensureColumnSyncTriggersPg(): Promise<string[]> {
  const installed: string[] = [];
  const triggerDdls: Array<{ name: string; sql: string }> = [
    {
      name: "trg_sync_projects_aliases",
      sql: `
        CREATE OR REPLACE FUNCTION fn_sync_projects_aliases() RETURNS TRIGGER AS $$
        BEGIN
          IF TG_OP = 'INSERT' THEN
            NEW.training_professional_text := COALESCE(NULLIF(NEW.training_professional_text, ''), NEW.training_prof_text);
            NEW.training_prof_text := COALESCE(NULLIF(NEW.training_prof_text, ''), NEW.training_professional_text);
            NEW.training_systems_text := COALESCE(NULLIF(NEW.training_systems_text, ''), NEW.training_system_text);
            NEW.training_system_text := COALESCE(NULLIF(NEW.training_system_text, ''), NEW.training_systems_text);
            NEW.interview_limit := COALESCE(NEW.interview_limit, NEW.max_interviews);
            NEW.max_interviews := COALESCE(NEW.max_interviews, NEW.interview_limit);
            NEW.training_limit := COALESCE(NEW.training_limit, NEW.max_trainings);
            NEW.max_trainings := COALESCE(NEW.max_trainings, NEW.training_limit);
            NEW.role_slug := COALESCE(NULLIF(NEW.role_slug, ''), NEW.slug);
          ELSE
            IF NEW.training_professional_text IS DISTINCT FROM OLD.training_professional_text AND NEW.training_prof_text IS NOT DISTINCT FROM OLD.training_prof_text THEN
              NEW.training_prof_text := NEW.training_professional_text;
            ELSIF NEW.training_prof_text IS DISTINCT FROM OLD.training_prof_text AND NEW.training_professional_text IS NOT DISTINCT FROM OLD.training_professional_text THEN
              NEW.training_professional_text := NEW.training_prof_text;
            END IF;

            IF NEW.training_systems_text IS DISTINCT FROM OLD.training_systems_text AND NEW.training_system_text IS NOT DISTINCT FROM OLD.training_system_text THEN
              NEW.training_system_text := NEW.training_systems_text;
            ELSIF NEW.training_system_text IS DISTINCT FROM OLD.training_system_text AND NEW.training_systems_text IS NOT DISTINCT FROM OLD.training_systems_text THEN
              NEW.training_systems_text := NEW.training_system_text;
            END IF;

            IF NEW.interview_limit IS DISTINCT FROM OLD.interview_limit AND NEW.max_interviews IS NOT DISTINCT FROM OLD.max_interviews THEN
              NEW.max_interviews := NEW.interview_limit;
            ELSIF NEW.max_interviews IS DISTINCT FROM OLD.max_interviews AND NEW.interview_limit IS NOT DISTINCT FROM OLD.interview_limit THEN
              NEW.interview_limit := NEW.max_interviews;
            END IF;

            IF NEW.training_limit IS DISTINCT FROM OLD.training_limit AND NEW.max_trainings IS NOT DISTINCT FROM OLD.max_trainings THEN
              NEW.max_trainings := NEW.training_limit;
            ELSIF NEW.max_trainings IS DISTINCT FROM OLD.max_trainings AND NEW.training_limit IS NOT DISTINCT FROM OLD.training_limit THEN
              NEW.training_limit := NEW.max_trainings;
            END IF;

            IF NEW.slug IS DISTINCT FROM OLD.slug AND (NEW.role_slug IS NULL OR NEW.role_slug = '') THEN
              NEW.role_slug := NEW.slug;
            END IF;
          END IF;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        DROP TRIGGER IF EXISTS trg_sync_projects_aliases ON projects;
        CREATE TRIGGER trg_sync_projects_aliases BEFORE INSERT OR UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION fn_sync_projects_aliases();
      `,
    },
    {
      name: "trg_sync_training_blocks_aliases",
      sql: `
        CREATE OR REPLACE FUNCTION fn_sync_training_blocks_aliases() RETURNS TRIGGER AS $$
        BEGIN
          IF TG_OP = 'INSERT' THEN
            NEW.materials_md := COALESCE(NULLIF(NEW.materials_md, ''), NEW.content);
            NEW.content := COALESCE(NULLIF(NEW.content, ''), NEW.materials_md);
            NEW.block_key := COALESCE(NULLIF(NEW.block_key, ''), NEW.stage);
            NEW.stage := COALESCE(NULLIF(NEW.stage, ''), NEW.block_key);
          ELSE
            IF NEW.materials_md IS DISTINCT FROM OLD.materials_md AND NEW.content IS NOT DISTINCT FROM OLD.content THEN
              NEW.content := NEW.materials_md;
            ELSIF NEW.content IS DISTINCT FROM OLD.content AND NEW.materials_md IS NOT DISTINCT FROM OLD.materials_md THEN
              NEW.materials_md := NEW.content;
            END IF;
            IF NEW.stage IS DISTINCT FROM OLD.stage AND NEW.block_key IS NOT DISTINCT FROM OLD.block_key THEN
              NEW.block_key := NEW.stage;
            ELSIF NEW.block_key IS DISTINCT FROM OLD.block_key AND NEW.stage IS NOT DISTINCT FROM OLD.stage THEN
              NEW.stage := NEW.block_key;
            END IF;
          END IF;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        DROP TRIGGER IF EXISTS trg_sync_training_blocks_aliases ON training_blocks;
        CREATE TRIGGER trg_sync_training_blocks_aliases BEFORE INSERT OR UPDATE ON training_blocks FOR EACH ROW EXECUTE FUNCTION fn_sync_training_blocks_aliases();
      `,
    },
    {
      name: "trg_sync_training_stage_tests_aliases",
      sql: `
        CREATE OR REPLACE FUNCTION fn_sync_training_stage_tests_aliases() RETURNS TRIGGER AS $$
        BEGIN
          IF TG_OP = 'INSERT' THEN
            NEW.questions_json := COALESCE(NULLIF(NEW.questions_json, ''), NEW.questions);
            NEW.questions := COALESCE(NULLIF(NEW.questions, ''), NEW.questions_json);
            NEW.pass_score := COALESCE(NEW.pass_score, NEW.passing_score);
            NEW.passing_score := COALESCE(NEW.passing_score, NEW.pass_score);
          ELSE
            IF NEW.questions_json IS DISTINCT FROM OLD.questions_json AND NEW.questions IS NOT DISTINCT FROM OLD.questions THEN
              NEW.questions := NEW.questions_json;
            ELSIF NEW.questions IS DISTINCT FROM OLD.questions AND NEW.questions_json IS NOT DISTINCT FROM OLD.questions_json THEN
              NEW.questions_json := NEW.questions;
            END IF;
            IF NEW.pass_score IS DISTINCT FROM OLD.pass_score AND NEW.passing_score IS NOT DISTINCT FROM OLD.passing_score THEN
              NEW.passing_score := NEW.pass_score;
            ELSIF NEW.passing_score IS DISTINCT FROM OLD.passing_score AND NEW.pass_score IS NOT DISTINCT FROM OLD.pass_score THEN
              NEW.pass_score := NEW.passing_score;
            END IF;
          END IF;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        DROP TRIGGER IF EXISTS trg_sync_training_stage_tests_aliases ON training_stage_tests;
        CREATE TRIGGER trg_sync_training_stage_tests_aliases BEFORE INSERT OR UPDATE ON training_stage_tests FOR EACH ROW EXECUTE FUNCTION fn_sync_training_stage_tests_aliases();
      `,
    },
    {
      name: "trg_sync_employers_aliases",
      sql: `
        CREATE OR REPLACE FUNCTION fn_sync_employers_aliases() RETURNS TRIGGER AS $$
        BEGIN
          IF TG_OP = 'INSERT' THEN
            NEW.name := COALESCE(NULLIF(NEW.name, ''), NEW.contact_name);
            NEW.contact_name := COALESCE(NULLIF(NEW.contact_name, ''), NEW.name);
            NEW.email := COALESCE(NULLIF(NEW.email, ''), NEW.contact_email);
            NEW.contact_email := COALESCE(NULLIF(NEW.contact_email, ''), NEW.email);
            NEW.phone := COALESCE(NULLIF(NEW.phone, ''), NEW.contact_phone);
            NEW.contact_phone := COALESCE(NULLIF(NEW.contact_phone, ''), NEW.phone);
            NEW.telegram_username := COALESCE(NULLIF(NEW.telegram_username, ''), NEW.contact_telegram);
            NEW.contact_telegram := COALESCE(NULLIF(NEW.contact_telegram, ''), NEW.telegram_username);
          ELSE
            IF NEW.name IS DISTINCT FROM OLD.name AND NEW.contact_name IS NOT DISTINCT FROM OLD.contact_name THEN NEW.contact_name := NEW.name;
            ELSIF NEW.contact_name IS DISTINCT FROM OLD.contact_name AND NEW.name IS NOT DISTINCT FROM OLD.name THEN NEW.name := NEW.contact_name; END IF;
            IF NEW.email IS DISTINCT FROM OLD.email AND NEW.contact_email IS NOT DISTINCT FROM OLD.contact_email THEN NEW.contact_email := NEW.email;
            ELSIF NEW.contact_email IS DISTINCT FROM OLD.contact_email AND NEW.email IS NOT DISTINCT FROM OLD.email THEN NEW.email := NEW.contact_email; END IF;
            IF NEW.phone IS DISTINCT FROM OLD.phone AND NEW.contact_phone IS NOT DISTINCT FROM OLD.contact_phone THEN NEW.contact_phone := NEW.phone;
            ELSIF NEW.contact_phone IS DISTINCT FROM OLD.contact_phone AND NEW.phone IS NOT DISTINCT FROM OLD.phone THEN NEW.phone := NEW.contact_phone; END IF;
            IF NEW.telegram_username IS DISTINCT FROM OLD.telegram_username AND NEW.contact_telegram IS NOT DISTINCT FROM OLD.contact_telegram THEN NEW.contact_telegram := NEW.telegram_username;
            ELSIF NEW.contact_telegram IS DISTINCT FROM OLD.contact_telegram AND NEW.telegram_username IS NOT DISTINCT FROM OLD.telegram_username THEN NEW.telegram_username := NEW.contact_telegram; END IF;
          END IF;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        DROP TRIGGER IF EXISTS trg_sync_employers_aliases ON employers;
        CREATE TRIGGER trg_sync_employers_aliases BEFORE INSERT OR UPDATE ON employers FOR EACH ROW EXECUTE FUNCTION fn_sync_employers_aliases();
      `,
    },
    {
      name: "trg_sync_file_storage_aliases",
      sql: `
        CREATE OR REPLACE FUNCTION fn_sync_file_storage_aliases() RETURNS TRIGGER AS $$
        BEGIN
          IF TG_OP = 'INSERT' THEN
            NEW.name := COALESCE(NULLIF(NEW.name, ''), NEW.filename);
            NEW.filename := COALESCE(NULLIF(NEW.filename, ''), NEW.name);
            NEW.original_url := COALESCE(NULLIF(NEW.original_url, ''), NEW.url);
            NEW.url := COALESCE(NULLIF(NEW.url, ''), NEW.original_url);
            NEW.file_size := COALESCE(NEW.file_size, NEW.size_bytes);
            NEW.size_bytes := COALESCE(NEW.size_bytes, NEW.file_size);
          ELSE
            IF NEW.name IS DISTINCT FROM OLD.name AND NEW.filename IS NOT DISTINCT FROM OLD.filename THEN NEW.filename := NEW.name;
            ELSIF NEW.filename IS DISTINCT FROM OLD.filename AND NEW.name IS NOT DISTINCT FROM OLD.name THEN NEW.name := NEW.filename; END IF;
            IF NEW.original_url IS DISTINCT FROM OLD.original_url AND NEW.url IS NOT DISTINCT FROM OLD.url THEN NEW.url := NEW.original_url;
            ELSIF NEW.url IS DISTINCT FROM OLD.url AND NEW.original_url IS NOT DISTINCT FROM OLD.original_url THEN NEW.original_url := NEW.url; END IF;
            IF NEW.file_size IS DISTINCT FROM OLD.file_size AND NEW.size_bytes IS NOT DISTINCT FROM OLD.size_bytes THEN NEW.size_bytes := NEW.file_size;
            ELSIF NEW.size_bytes IS DISTINCT FROM OLD.size_bytes AND NEW.file_size IS NOT DISTINCT FROM OLD.file_size THEN NEW.file_size := NEW.size_bytes; END IF;
          END IF;
          RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        DROP TRIGGER IF EXISTS trg_sync_file_storage_aliases ON file_storage;
        CREATE TRIGGER trg_sync_file_storage_aliases BEFORE INSERT OR UPDATE ON file_storage FOR EACH ROW EXECUTE FUNCTION fn_sync_file_storage_aliases();
      `,
    },
  ];

  for (const t of triggerDdls) {
    try {
      await executeProTalkQuery(t.sql);
      installed.push(t.name);
    } catch (err: any) {
      console.warn(`[PG Triggers] Failed installing ${t.name}:`, err?.message);
    }
  }
  return installed;
}

export async function compactTransactionTelegramNotificationsPg(force = false): Promise<{
  beforeBytes: number;
  afterBytes: number;
  rowCount: number;
  method: string;
}> {
  const stats = await queryAllPg<{ bytes: string | number; cnt: string | number }>(
    `SELECT pg_total_relation_size('transaction_telegram_notifications') AS bytes,
            (SELECT COUNT(*) FROM transaction_telegram_notifications) AS cnt;`
  ).catch(() => []);
  const beforeBytes = Number(stats?.[0]?.bytes || 0);
  const rowCount = Number(stats?.[0]?.cnt || 0);

  if (!force && beforeBytes <= 512 * 1024) {
    return { beforeBytes, afterBytes: beforeBytes, rowCount, method: "skipped_already_compact" };
  }

  let method = "vacuum_full";
  try {
    await executeProTalkQuery(`VACUUM FULL transaction_telegram_notifications;`);
  } catch (vacErr: any) {
    method = "truncate_reinsert";
    console.warn("[PG Compact] VACUUM FULL unavailable, using safe atomic copy + TRUNCATE:", vacErr?.message);
    const snapshot = await queryAllPg<any>(
      `SELECT DISTINCT ON (transaction_id) id, transaction_id, chat_id, status, response_data, sent_at
       FROM transaction_telegram_notifications
       WHERE transaction_id IS NOT NULL
       ORDER BY transaction_id, id DESC;`
    );
    if (snapshot.length > 0 || rowCount === 0) {
      await executeProTalkQuery(`TRUNCATE TABLE transaction_telegram_notifications RESTART IDENTITY;`);
      const BATCH = 50;
      for (let i = 0; i < snapshot.length; i += BATCH) {
        const chunk = snapshot.slice(i, i + BATCH);
        const valuesSql = chunk
          .map((r) => {
            const esc = (v: any) => (v === null || v === undefined ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);
            return `(${Number(r.id)}, ${esc(r.transaction_id)}, ${esc(r.chat_id)}, ${esc(r.status)}, ${esc(r.response_data)}, ${r.sent_at ? esc(r.sent_at) : "NOW()"})`;
          })
          .join(",\n");
        await executeProTalkQuery(
          `INSERT INTO transaction_telegram_notifications (id, transaction_id, chat_id, status, response_data, sent_at)
           OVERRIDING SYSTEM VALUE VALUES ${valuesSql}
           ON CONFLICT (transaction_id) DO NOTHING;`
        );
      }
      await executeProTalkQuery(
        `SELECT setval(pg_get_serial_sequence('transaction_telegram_notifications', 'id'), GREATEST(COALESCE((SELECT MAX(id) FROM transaction_telegram_notifications), 1), 1), true);`
      ).catch(() => {});
    }
  }

  const afterStats = await queryAllPg<{ bytes: string | number; cnt: string | number }>(
    `SELECT pg_total_relation_size('transaction_telegram_notifications') AS bytes,
            (SELECT COUNT(*) FROM transaction_telegram_notifications) AS cnt;`
  ).catch(() => []);

  return {
    beforeBytes,
    afterBytes: Number(afterStats?.[0]?.bytes || 0),
    rowCount: Number(afterStats?.[0]?.cnt || 0),
    method,
  };
}

// Allow running directly via `npx tsx server/db/pgSchemaFix.ts`
const isMain = process.argv[1] && process.argv[1].endsWith("pgSchemaFix.ts");
if (isMain) {
  ensurePgSchemaAndHygiene()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("[PG Schema Fix] Fatal error:", err);
      process.exit(1);
    });
}
