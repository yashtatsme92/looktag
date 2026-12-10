do $$
declare
  old_path text;
  new_path text;
begin
  for old_path in
    select '/looks/' || name || '.jpg'
    from unnest(array[
      'allee-saturday', 'casa-late-light', 'city-cut',
      'coastal-linen', 'elena-carbon-suit', 'elena-kreuzberg-saturday',
      'elena-late-reservation', 'elena-tiergarten-coat', 'gallery-hour',
      'jonas-grey-briefing', 'kai-brown-study', 'kai-earth-layers',
      'kai-slow-knit', 'kai-soft-cardigan', 'quiet-tailor',
      'stein-binder-desk', 'studio-knit', 'sunday-coat'
    ]) as name
    union all
    select '/looks/houses/' || name || suffix || '.jpg'
    from unnest(array[
      'allee-cloth_barrel-trouser', 'allee-cloth_car-coat', 'allee-cloth_merino-column',
      'casa-velato_block-pump', 'casa-velato_coil-hoop', 'casa-velato_satin-mini',
      'stein-binder_linen-shirt', 'stein-binder_pressed-trouser', 'stein-binder_wool-jacket'
    ]) as name
    cross join unnest(array['', '-worn']) as suffix
  loop
    new_path := left(old_path, length(old_path) - 4) || '.webp';

    update looks set image_src = new_path where image_src = old_path;
    update fashion_labels set cover_src = new_path where cover_src = old_path;
    update fashion_styles set image_src = new_path where image_src = old_path;
    update fashion_styles
      set images_json = replace(images_json, '"' || old_path || '"', '"' || new_path || '"')
      where position('"' || old_path || '"' in images_json) > 0;

    delete from seeded_items
      where kind = 'image' and id = old_path
      and exists (select 1 from seeded_items where kind = 'image' and id = new_path);
    update seeded_items set id = new_path where kind = 'image' and id = old_path;
  end loop;
end $$;
