BEGIN;

CREATE TABLE game_rule.skill_bonds (
    id BIGSERIAL PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    tier TEXT NOT NULL CHECK (tier IN ('fifth', 'sixth')),
    job_class_key TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('confirmed', 'inferred', 'rep_pending')),
    note TEXT,
    kind TEXT NOT NULL CHECK (kind IN ('enhance', 'fifth_skill', 'mastery', 'sixth_skill')),
    title TEXT,
    icon_skill_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    since_version TEXT,
    until_version TEXT,
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX skill_bonds_tier_job_class_key_idx ON game_rule.skill_bonds(tier, job_class_key);

CREATE TABLE game_rule.skill_bond_members (
    bond_id BIGINT NOT NULL REFERENCES game_rule.skill_bonds(id) ON DELETE CASCADE ON UPDATE CASCADE,
    skill_id TEXT NOT NULL CHECK (skill_id ~ '^[0-9]+$'),
    skill_name TEXT NOT NULL,
    job_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    PRIMARY KEY (bond_id, skill_id),
    UNIQUE (bond_id, position)
);
CREATE INDEX skill_bond_members_skill_id_idx ON game_rule.skill_bond_members(skill_id);

CREATE TABLE game_rule.skill_parts (
    id BIGSERIAL PRIMARY KEY,
    job_class_key TEXT NOT NULL,
    parent_skill_id TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('doc', 'manual')),
    skill_id TEXT NOT NULL,
    skill_name TEXT NOT NULL,
    position INTEGER NOT NULL,
    since_version TEXT,
    until_version TEXT,
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(3) NOT NULL,
    UNIQUE (job_class_key, parent_skill_id, skill_id)
);
CREATE INDEX skill_parts_skill_id_idx ON game_rule.skill_parts(skill_id);

CREATE TABLE game_rule.job_fifth_skill_cores (
    job_class_key TEXT NOT NULL,
    skill_id TEXT NOT NULL,
    skill_name TEXT NOT NULL,
    position INTEGER NOT NULL,
    since_version TEXT,
    until_version TEXT,
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(3) NOT NULL,
    PRIMARY KEY (job_class_key, skill_id)
);

CREATE TABLE game_rule.skill_bond_revisions (
    id BIGSERIAL PRIMARY KEY,
    target TEXT NOT NULL CHECK (target IN ('bond', 'part', 'fifth_core')),
    target_key TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('seed', 'create', 'update', 'delete')),
    before JSONB,
    after JSONB,
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX skill_bond_revisions_target_target_key_idx ON game_rule.skill_bond_revisions(target, target_key);

COMMIT;
