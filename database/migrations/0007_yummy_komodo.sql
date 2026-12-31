
CREATE TABLE "user_permissions" (
    "user_id" uuid NOT NULL,
    "permission_id" uuid NOT NULL,
    "assigned_by" uuid,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "user_permissions_user_id_permission_id_pk"
        PRIMARY KEY ("user_id", "permission_id")
);

--> statement-breakpoint

ALTER TABLE "user_permissions"
    ADD CONSTRAINT "user_permissions_user_id_profiles_id_fk"
    FOREIGN KEY ("user_id")
    REFERENCES "public"."profiles"("id")
    ON DELETE RESTRICT ON UPDATE NO ACTION;

--> statement-breakpoint

ALTER TABLE "user_permissions"
    ADD CONSTRAINT "user_permissions_permission_id_permissions_id_fk"
    FOREIGN KEY ("permission_id")
    REFERENCES "public"."permissions"("id")
    ON DELETE RESTRICT ON UPDATE NO ACTION;

--> statement-breakpoint

ALTER TABLE "user_permissions"
    ADD CONSTRAINT "user_permissions_assigned_by_profiles_id_fk"
    FOREIGN KEY ("assigned_by")
    REFERENCES "public"."profiles"("id")
    ON DELETE SET NULL ON UPDATE NO ACTION;

--> statement-breakpoint

CREATE INDEX "user_permissions_permission_id_idx"
    ON "user_permissions" USING btree ("permission_id");

--> statement-breakpoint

CREATE INDEX "user_permissions_assigned_by_idx"
    ON "user_permissions" USING btree ("assigned_by");

--> statement-breakpoint

ALTER TABLE "public"."user_permissions" ENABLE ROW LEVEL SECURITY;

--> statement-breakpoint

REVOKE ALL ON TABLE "public"."user_permissions"
    FROM anon, authenticated, service_role;
