-- Preserve existing variant identifiers and prices; add reversible orientation choices.
DO $$
DECLARE p record; v jsonb; result jsonb; other jsonb; w integer; h integer; d numeric; direction text; alternate text; alt_id text; base_label text;
BEGIN
 FOR p IN SELECT id,variants FROM keepsakes_products WHERE provider='IN_HOUSE' AND retired_at IS NULL AND catalogue_key IN('magnet','jacketed-print','framed-photo','acrylic-display') LOOP
  result='[]'::jsonb;
  FOR v IN SELECT value FROM jsonb_array_elements(p.variants) LOOP
   w=(v->'printSpec'->>'widthPx')::integer;h=(v->'printSpec'->>'heightPx')::integer;d=(v->'printSpec'->>'dpi')::numeric;
   IF w IS NULL OR h IS NULL OR d IS NULL OR w=h OR v ? 'orientation' THEN result=result||jsonb_build_array(v);CONTINUE;END IF;
   direction=CASE WHEN w>h THEN 'LANDSCAPE' ELSE 'PORTRAIT' END;alternate=CASE WHEN w>h THEN 'PORTRAIT' ELSE 'LANDSCAPE' END;
   base_label=trim(regexp_replace(v->>'label','[0-9]+([.][0-9]+)?[[:space:]]*[×x][[:space:]]*[0-9]+([.][0-9]+)?([[:space:]]*in)?','','g'));
   IF base_label='' THEN base_label='Standard';END IF;
   result=result||jsonb_build_array(v||jsonb_build_object('orientation',direction,'label',base_label||' · '||initcap(direction)));
   alt_id=(v->>'id')||'_'||lower(alternate);
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p.variants) e WHERE e->>'id'=alt_id) AND jsonb_array_length(result)<30 THEN
    other=v||jsonb_build_object('id',alt_id,'orientation',alternate,'label',base_label||' · '||initcap(alternate),'dimensions',rtrim(rtrim(to_char(h/d,'FM999990.00'),'0'),'.')||' × '||rtrim(rtrim(to_char(w/d,'FM999990.00'),'0'),'.')||' in','printSpec',(v->'printSpec')||jsonb_build_object('widthPx',h,'heightPx',w));
    result=result||jsonb_build_array(other);
   END IF;
  END LOOP;
  UPDATE keepsakes_products SET variants=result,updated_at=now() WHERE id=p.id;
 END LOOP;
END $$;
