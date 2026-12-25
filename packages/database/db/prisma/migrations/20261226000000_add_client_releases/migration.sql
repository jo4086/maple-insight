-- REQ005 클라이언트 패치 기록(본섭 · 테섭). 설계: docs/REQUESTS/REQ005/client-releases.md
BEGIN;

CREATE TABLE game_data.client_releases (
    server TEXT NOT NULL CHECK (server IN ('kms', 'kmst')),
    version TEXT NOT NULL CHECK (version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
    minor INTEGER NOT NULL DEFAULT 0 CHECK (minor >= 0),
    released_on DATE,
    cdn_path TEXT,
    cdn_uploaded_at TIMESTAMPTZ(3),
    test_starts_on DATE,
    test_ends_on DATE,
    paired_server TEXT CHECK (paired_server IN ('kms', 'kmst')),
    paired_version TEXT CHECK (paired_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
    pair_status TEXT NOT NULL DEFAULT 'inferred' CHECK (pair_status IN ('inferred', 'confirmed')),
    source TEXT NOT NULL CHECK (source IN ('cdn', 'openapi', 'testworld', 'manual')),
    note TEXT,
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT client_releases_pkey PRIMARY KEY (server, version, minor),
    -- 운영기간은 테섭만, 시작 ≤ 종료
    CHECK (server = 'kmst' OR (test_starts_on IS NULL AND test_ends_on IS NULL)),
    CHECK (test_starts_on IS NULL OR test_ends_on IS NULL OR test_starts_on <= test_ends_on),
    -- 짝은 서버와 버전을 함께, 다른 서버로
    CHECK ((paired_server IS NULL) = (paired_version IS NULL)),
    CHECK (paired_server IS NULL OR paired_server <> server)
);
CREATE INDEX client_releases_server_released_on_idx ON game_data.client_releases(server, released_on);

CREATE TABLE game_data.client_release_notices (
    notice_source TEXT NOT NULL CHECK (notice_source IN ('openapi', 'testworld')),
    notice_id INTEGER NOT NULL CHECK (notice_id > 0),
    server TEXT NOT NULL,
    version TEXT NOT NULL,
    minor INTEGER NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    posted_on DATE NOT NULL,
    CONSTRAINT client_release_notices_pkey PRIMARY KEY (notice_source, notice_id),
    CONSTRAINT client_release_notices_server_version_minor_fkey FOREIGN KEY (server, version, minor)
        REFERENCES game_data.client_releases(server, version, minor) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX client_release_notices_server_version_minor_idx ON game_data.client_release_notices(server, version, minor);

COMMIT;
