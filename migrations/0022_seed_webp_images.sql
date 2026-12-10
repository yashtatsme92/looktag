do $$
declare
  old_path text;
  new_path text;
begin
  for old_path in
    select '/looks/' || name || '.jpg'
    from unnest(array[
      'amara-charcoal-fleece-pleats', 'amara-oat-cardigan-wide-denim',
      'amara-oatmeal-utility-knit', 'amara-quilted-cord-commute',
      'ines-emerald-cocktail', 'ines-midnight-champagne', 'ines-ruby-hour', 'ines-velvet-soiree',
      'leo-black-on-black', 'leo-black-tie-minimal', 'leo-bordeaux-supper-club', 'leo-midnight-navy',
      'nora-black-satin', 'nora-camel-grey', 'nora-quiet-office', 'nora-tofu-denim',
      'sofia-breton-weekend', 'sofia-dune-path-midi', 'sofia-sardine-blue-set', 'sofia-sun-bleached-linen',
      'tobias-park-walk', 'tobias-quiet-office-cord', 'tobias-raw-denim-sunday', 'tobias-wax-merino'
    ]) as name
    union all
    select '/looks/houses/' || name || suffix || '.jpg'
    from unnest(array[
      'ashby-reed_charcoal-overcoat', 'ashby-reed_contrast-collar-shirt', 'ashby-reed_relaxed-wool-trousers',
      'baltic-hem_linen-shirt-dress', 'baltic-hem_linen-trousers', 'baltic-hem_wrap-linen-dress',
      'casimir-noon_beaded-clutch', 'casimir-noon_pleated-gown', 'casimir-noon_velvet-jacket',
      'halvard-dune_asymmetric-top', 'halvard-dune_column-skirt', 'halvard-dune_fold-dress',
      'fernhollow_hand-padded-blazer', 'fernhollow_long-wrap-coat', 'fernhollow_pleat-trouser',
      'maison-calve_cape-back-dress', 'maison-calve_lace-gown', 'maison-calve_satin-column',
      'nordmark-knit_cable-sweater', 'nordmark-knit_merino-rib-polo', 'nordmark-knit_mohair-cardigan',
      'thistlewick_patchwork-bomber', 'thistlewick_textile-tote', 'thistlewick_washed-wide-trousers'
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
