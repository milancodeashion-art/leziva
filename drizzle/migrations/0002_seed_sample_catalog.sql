-- SAMPLE CATALOG for development/preview. Replace with the real catalogue before launch.
INSERT INTO public.categories (slug, name, description, image_url, sort_order) VALUES
('sarees','Sarees','Handwoven silks and breathable cottons, draped for every occasion.','/__l5e/assets-v1/b8bd5512-3791-4383-ad94-22be5b0bee07/p-saree-blue.jpg',1),
('dresses','Dresses','Easy, considered silhouettes in linen and cotton.','/__l5e/assets-v1/f4a0395b-0835-4136-b4ff-0ba1411ef71c/p-dress-blue.jpg',2),
('kurtis','Kurtis & Ethnic Wear','Everyday ethnic wear with hand-finished detail.','/__l5e/assets-v1/e341fe3c-6306-4add-8b52-a6ced70d1522/p-kurti-white.jpg',3),
('co-ord-sets','Co-ord Sets','Matched sets in relaxed, natural fabrics.','/__l5e/assets-v1/3ae5a5fd-9cba-4974-b188-8c6035eae513/p-coord-sand.jpg',4),
('festive-wear','Festive Wear','Celebration pieces with embroidery and zari.','/__l5e/assets-v1/1f2e390d-bba8-4c07-aed6-1349a1c77d83/p-festive-coral.jpg',5);

INSERT INTO public.collections (slug, name, description, sort_order) VALUES
('new-arrivals','New Arrivals','The latest pieces from the atelier.',1),
('festive','Festive Collection','Pieces for weddings, pujas and celebrations.',2);

WITH c AS (SELECT slug, id FROM public.categories)
INSERT INTO public.products (slug, name, description, fabric, care, category_id, price_paise, compare_at_paise, status, recommended_rank, created_at)
SELECT v.slug, v.name, v.description, v.fabric, v.care, c.id, v.price, v.compare, 'published', v.rank, now() - (v.age || ' days')::interval
FROM (VALUES
 ('neel-silk-saree','Neel Silk Saree','A deep editorial blue silk saree with a woven coral border and matching blouse piece.','Pure silk with zari border. Saree 5.5 m, blouse piece 0.8 m.','Dry clean only. Store folded in muslin.','sarees',1849900,NULL::int,1,2),
 ('kesar-handloom-saree','Kesar Handloom Saree','A light coral handloom cotton saree with an ivory border, made for long summer days.','Handloom cotton. Saree 5.5 m, blouse piece 0.8 m.','Gentle hand wash in cold water. Dry in shade.','sarees',649900,799900,3,6),
 ('chandni-zari-saree','Chandni Zari Saree','Ivory silk with a soft gold zari border — quiet, luminous, timeless.','Silk blend with zari. Saree 5.5 m, blouse piece 0.8 m.','Dry clean only.','sarees',1299900,NULL,4,20),
 ('samudra-linen-dress','Samudra Linen Dress','A tiered midi dress in deep blue linen with full balloon sleeves and side pockets.','100% linen.','Machine wash cold, gentle cycle. Iron while damp.','dresses',459900,NULL,2,3),
 ('gulmohar-tiered-maxi','Gulmohar Tiered Maxi','A terracotta cotton maxi with soft tiers and gathered sleeves.','Cotton voile with cotton lining.','Machine wash cold. Do not bleach.','dresses',389900,NULL,6,12),
 ('noor-chikankari-kurta','Noor Chikankari Kurta Set','White cotton kurta with hand chikankari, paired with straight embroidered pants.','Cotton mulmul with hand embroidery.','Hand wash separately in cold water.','kurtis',349900,NULL,5,8),
 ('indigo-booti-kurta','Indigo Booti Kurta','Hand block printed indigo kurta with a notched neckline and printed cuffs.','Hand block printed cotton.','Hand wash separately; colour may bleed initially.','kurtis',229900,NULL,7,1),
 ('reet-linen-coord','Reet Linen Co-ord','A relaxed shirt and wide-leg trouser set in natural sand linen.','Linen-cotton blend.','Machine wash cold, gentle cycle.','co-ord-sets',529900,NULL,8,5),
 ('utsav-embroidered-lehenga','Utsav Embroidered Lehenga','Coral lehenga set with gold sequin and zari embroidery and a sheer net dupatta.','Silk organza lehenga, net dupatta, lined blouse.','Dry clean only. Store flat.','festive-wear',3499900,NULL,3,15)
) AS v(slug,name,description,fabric,care,cat,price,compare,rank,age)
JOIN c ON c.slug = v.cat;

INSERT INTO public.product_images (product_id, url, alt, sort_order)
SELECT p.id, v.url, v.alt, 0 FROM public.products p JOIN (VALUES
 ('neel-silk-saree','/__l5e/assets-v1/b8bd5512-3791-4383-ad94-22be5b0bee07/p-saree-blue.jpg','Model wearing the deep blue Neel silk saree with coral border'),
 ('kesar-handloom-saree','/__l5e/assets-v1/e7bd965a-11e2-44a4-a020-707d383c6c1e/p-saree-coral.jpg','Model wearing the coral Kesar handloom cotton saree'),
 ('chandni-zari-saree','/__l5e/assets-v1/a6afdf8c-576b-4aa0-a54f-9ef9e8ef2699/p-saree-ivory.jpg','Model wearing the ivory Chandni silk saree with gold border'),
 ('samudra-linen-dress','/__l5e/assets-v1/f4a0395b-0835-4136-b4ff-0ba1411ef71c/p-dress-blue.jpg','Model wearing the blue Samudra tiered linen dress'),
 ('gulmohar-tiered-maxi','/__l5e/assets-v1/e163367a-36d2-4df2-986b-bd7241bc6673/p-dress-coral.jpg','Model wearing the terracotta Gulmohar tiered maxi dress'),
 ('noor-chikankari-kurta','/__l5e/assets-v1/e341fe3c-6306-4add-8b52-a6ced70d1522/p-kurti-white.jpg','Model wearing the white Noor chikankari kurta set'),
 ('indigo-booti-kurta','/__l5e/assets-v1/eeccc590-5265-4f4b-8408-aaba15cce269/p-kurti-indigo.jpg','Model wearing the indigo block printed Booti kurta'),
 ('reet-linen-coord','/__l5e/assets-v1/3ae5a5fd-9cba-4974-b188-8c6035eae513/p-coord-sand.jpg','Model wearing the sand Reet linen shirt and trouser set'),
 ('utsav-embroidered-lehenga','/__l5e/assets-v1/1f2e390d-bba8-4c07-aed6-1349a1c77d83/p-festive-coral.jpg','Model wearing the coral Utsav embroidered lehenga set')
) AS v(slug,url,alt) ON v.slug = p.slug;

-- Variants: sarees are free size; apparel XS–XL
INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, stock_on_hand)
SELECT p.id, upper(replace(p.slug,'-','')) || '-FS', 'Free Size', v.color, v.hex, v.stock
FROM public.products p JOIN (VALUES
 ('neel-silk-saree','Editorial Blue','#226192',6),
 ('kesar-handloom-saree','Coral','#EF8557',10),
 ('chandni-zari-saree','Ivory','#EAE6DE',0)
) AS v(slug,color,hex,stock) ON v.slug = p.slug;

INSERT INTO public.product_variants (product_id, sku, size, color, color_hex, stock_on_hand)
SELECT p.id, upper(left(replace(p.slug,'-',''),14)) || '-' || s.size, s.size, v.color, v.hex,
  CASE WHEN s.size = 'XL' AND p.slug IN ('samudra-linen-dress','reet-linen-coord') THEN 0 ELSE 4 END
FROM public.products p
JOIN (VALUES
 ('samudra-linen-dress','Deep Blue','#1F3F73'),
 ('gulmohar-tiered-maxi','Terracotta','#C8644B'),
 ('noor-chikankari-kurta','White','#F7F5F0'),
 ('indigo-booti-kurta','Indigo','#2A3F7A'),
 ('reet-linen-coord','Sand','#CBBFAE'),
 ('utsav-embroidered-lehenga','Coral Gold','#E77F62')
) AS v(slug,color,hex) ON v.slug = p.slug
CROSS JOIN (VALUES ('XS'),('S'),('M'),('L'),('XL')) AS s(size);

INSERT INTO public.product_collections (product_id, collection_id)
SELECT p.id, co.id FROM public.products p, public.collections co
WHERE co.slug = 'new-arrivals' AND p.slug IN ('indigo-booti-kurta','neel-silk-saree','samudra-linen-dress','reet-linen-coord','kesar-handloom-saree','noor-chikankari-kurta');
INSERT INTO public.product_collections (product_id, collection_id)
SELECT p.id, co.id FROM public.products p, public.collections co
WHERE co.slug = 'festive' AND p.slug IN ('utsav-embroidered-lehenga','chandni-zari-saree','neel-silk-saree');