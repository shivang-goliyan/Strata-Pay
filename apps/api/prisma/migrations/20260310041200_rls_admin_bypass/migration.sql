-- Add admin bypass policy to tables with FORCE ROW LEVEL SECURITY
-- The User table has FORCE RLS which blocks even the table owner.
-- This policy allows super admin operations by checking a session variable.

CREATE POLICY admin_bypass ON "User"
  USING (current_setting('app.bypass_rls', true) = 'true');

-- Apply same bypass to other RLS-enabled tables for consistency
CREATE POLICY admin_bypass ON "Subscription"
  USING (current_setting('app.bypass_rls', true) = 'true');

CREATE POLICY admin_bypass ON "Invoice"
  USING (current_setting('app.bypass_rls', true) = 'true');

CREATE POLICY admin_bypass ON "ApiKey"
  USING (current_setting('app.bypass_rls', true) = 'true');

CREATE POLICY admin_bypass ON "WebhookEndpoint"
  USING (current_setting('app.bypass_rls', true) = 'true');

CREATE POLICY admin_bypass ON "AuditLog"
  USING (current_setting('app.bypass_rls', true) = 'true');
