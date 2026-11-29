-- Índices de rendimiento y escalabilidad (Fase B)
CREATE INDEX IF NOT EXISTS "assets_monitor_enabled_host_state_idx" ON "assets"("monitor_enabled", "host_state");
CREATE INDEX IF NOT EXISTS "assets_monitor_enabled_is_critical_idx" ON "assets"("monitor_enabled", "is_critical");
CREATE INDEX IF NOT EXISTS "assets_hostname_idx" ON "assets"("hostname");
CREATE INDEX IF NOT EXISTS "assets_agent_last_seen_at_idx" ON "assets"("agent_last_seen_at");
CREATE INDEX IF NOT EXISTS "assets_warranty_expiry_idx" ON "assets"("warranty_expiry");
CREATE INDEX IF NOT EXISTS "assets_purchase_date_idx" ON "assets"("purchase_date");
CREATE INDEX IF NOT EXISTS "assets_department_id_idx" ON "assets"("department_id");
CREATE INDEX IF NOT EXISTS "assets_assigned_employee_id_idx" ON "assets"("assigned_employee_id");
CREATE INDEX IF NOT EXISTS "assets_parent_asset_id_idx" ON "assets"("parent_asset_id");
CREATE INDEX IF NOT EXISTS "assets_supplier_id_idx" ON "assets"("supplier_id");

CREATE INDEX IF NOT EXISTS "maintenances_status_scheduled_date_idx" ON "maintenances"("status", "scheduled_date");
CREATE INDEX IF NOT EXISTS "maintenances_scheduled_date_idx" ON "maintenances"("scheduled_date");

CREATE INDEX IF NOT EXISTS "tickets_created_at_idx" ON "tickets"("created_at");
CREATE INDEX IF NOT EXISTS "tickets_status_priority_created_at_idx" ON "tickets"("status", "priority", "created_at");
CREATE INDEX IF NOT EXISTS "tickets_status_resolved_at_idx" ON "tickets"("status", "resolved_at");
CREATE INDEX IF NOT EXISTS "tickets_asset_id_source_status_idx" ON "tickets"("asset_id", "source", "status");
CREATE INDEX IF NOT EXISTS "tickets_assigned_to_id_idx" ON "tickets"("assigned_to_id");

CREATE INDEX IF NOT EXISTS "audit_logs_entity_entity_id_created_at_idx" ON "audit_logs"("entity", "entity_id", "created_at");
CREATE INDEX IF NOT EXISTS "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at");

CREATE INDEX IF NOT EXISTS "monitor_checks_checked_at_idx" ON "monitor_checks"("checked_at");

CREATE INDEX IF NOT EXISTS "stock_movements_type_created_at_idx" ON "stock_movements"("type", "created_at");
CREATE INDEX IF NOT EXISTS "stock_movements_location_id_created_at_idx" ON "stock_movements"("location_id", "created_at");
CREATE INDEX IF NOT EXISTS "stock_movements_asset_id_idx" ON "stock_movements"("asset_id");
CREATE INDEX IF NOT EXISTS "stock_movements_ticket_id_idx" ON "stock_movements"("ticket_id");
CREATE INDEX IF NOT EXISTS "stock_movements_maintenance_id_idx" ON "stock_movements"("maintenance_id");
