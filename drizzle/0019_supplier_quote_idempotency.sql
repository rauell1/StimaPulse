-- Earlier releases persisted bearer invitation tokens directly. The application
-- now persists only SHA-256 digests, so revoke pre-migration links rather than
-- retaining a mixed storage format that could silently weaken the boundary.
UPDATE "supplier_invitations"
SET "status" = 'revoked', "updated_at" = now()
WHERE "status" IN ('pending', 'viewed');
--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_quotes_rfq_supplier_unique" ON "supplier_quotes" USING btree ("rfq_id","supplier_id");
