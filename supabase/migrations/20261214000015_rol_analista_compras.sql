-- =============================================================================
-- El rol «Comprador» pasa a llamarse «Analista de Compras» (solo el nombre que se
-- muestra; el código COMPRADOR, los permisos y los datos no cambian).
-- =============================================================================
update public.roles
   set nombre = 'Analista de Compras',
       descripcion = 'Analiza el requerimiento, cotiza, compara ofertas y emite las órdenes de compra.'
 where codigo = 'COMPRADOR';
