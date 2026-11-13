-- Seed: DEMO schemes for the fresh Supabase project. Names start with [DEMO] so they are easy to delete:
--   delete from public.government_schemes where name like '[DEMO]%';
insert into public.government_schemes
  (name, description, department, category, benefit, eligibility, crops, districts, documents, application_url, source_url, last_verified, is_active)
values
  ('[DEMO] Rubber replanting assistance', 'Financial assistance for replanting old rubber holdings with high-yielding clones.',
   'Demo department', 'Subsidy', 'Demo amount per hectare', 'Small growers with a registered holding',
   array['Rubber'], array['Kottayam','Idukki','Pathanamthitta','Ernakulam'], array['Land tax receipt','Aadhaar','Bank passbook'],
   null, null, current_date, true),
  ('[DEMO] Black pepper rehabilitation', 'Support for replanting pepper gardens affected by foot rot, with planting material and soil ameliorants.',
   'Demo department', 'Rehabilitation', 'Planting material and inputs', 'Farmers with pepper vines damaged by disease',
   array['Black Pepper'], array['All districts of Kerala'], array['Land tax receipt','Aadhaar'],
   null, null, current_date, true),
  ('[DEMO] Cardamom irrigation support', 'Subsidy for sprinkler and drip irrigation and farm ponds in cardamom plantations.',
   'Demo department', 'Irrigation', 'Demo percentage of cost', 'Registered cardamom growers',
   array['Cardamom'], array['Idukki','Wayanad'], array['Registration certificate','Quotation','Bank passbook'],
   null, null, current_date, true),
  ('[DEMO] Crop insurance for plantation crops', 'Insurance cover for crop loss from flood, landslide, drought and wild animal attack.',
   'Demo department', 'Insurance', 'Compensation as per assessed loss', 'All farmers who enrol before the season',
   array[]::text[], array['All districts of Kerala'], array['Land tax receipt','Aadhaar','Bank passbook'],
   null, null, current_date, true),
  ('[DEMO] Wild animal damage compensation', 'Compensation for crop damage caused by elephant, wild boar and other wild animals.',
   'Demo department', 'Compensation', 'Compensation as per assessed loss', 'Farmers with verified crop damage',
   array[]::text[], array['Wayanad','Idukki','Palakkad','Kannur','Malappuram'], array['Damage report','Land tax receipt'],
   null, null, current_date, true);
