-- Preserve historical sandbox records; new orders explicitly select their runtime mode.
ALTER TABLE keepsakes_orders DROP CONSTRAINT keepsakes_orders_mode_check;
ALTER TABLE keepsakes_orders ADD CONSTRAINT keepsakes_orders_mode_check CHECK(mode IN('TEST','LIVE'));
