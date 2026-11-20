-- Seed data for local development and fresh Supabase projects.
-- Categories mirror src/data/demo.ts. The demo job ids are stable UUIDs so
-- links survive a `supabase db reset`. Demo jobs are flagged is_demo = true
-- and the apply-to-job function refuses to accept applications for them.
-- Worker demo profiles are intentionally not seeded: they require auth users.

insert into public.categories (slug, name, description, icon, sort) values
  ('engineering', 'Engineering', 'Software, hardware and systems roles.', 'code', 1),
  ('design', 'Design', 'Product, graphic and interaction design.', 'pen', 2),
  ('construction', 'Construction', 'Site work, trades and skilled labour.', 'hammer', 3),
  ('healthcare', 'Healthcare', 'Nursing, care and clinical support.', 'heart', 4),
  ('hospitality', 'Hospitality', 'Hotels, catering and event work.', 'cup', 5),
  ('retail', 'Retail', 'Shop floors, stock and customer service.', 'bag', 6),
  ('logistics', 'Logistics', 'Driving, warehousing and delivery.', 'truck', 7),
  ('education', 'Education', 'Teaching, tutoring and training.', 'book', 8),
  ('finance', 'Finance', 'Accounting, analysis and bookkeeping.', 'chart', 9),
  ('marketing', 'Marketing', 'Growth, content and brand roles.', 'megaphone', 10),
  ('cleaning', 'Cleaning', 'Domestic, commercial and specialist cleaning.', 'sparkle', 11),
  ('electrical', 'Electrical', 'Electricians, wiring and maintenance.', 'bolt', 12),
  ('plumbing', 'Plumbing', 'Plumbers, fitters and repair work.', 'drop', 13),
  ('automotive', 'Automotive', 'Mechanics, servicing and bodywork.', 'wrench', 14),
  ('media', 'Media', 'Video, photography and production.', 'camera', 15),
  ('administration', 'Administration', 'Office, EA and data entry work.', 'folder', 16)
on conflict (slug) do nothing;

insert into public.jobs (
  id, company_name, title, description, responsibilities, requirements,
  category, location, work_arrangement, employment_type, experience_level,
  pay_min, pay_max, pay_currency, pay_period, is_demo, status, created_at
) values
  (
    'd0000000-0000-4000-8000-000000000001',
    'Bright Sparks Electrical',
    'Electricians needed for residential rewiring project',
    'We are recruiting licensed electricians for a residential rewiring programme across Bengaluru. Work is on-site with flexible scheduling. Tools and safety equipment provided. Candidates must hold a valid electrical licence and be comfortable working at height.',
    array[
      'Carry out full and partial rewiring of residential properties',
      'Install consumer units, sockets and lighting circuits',
      'Test circuits and complete certification',
      'Report hazards and defects to the site supervisor'
    ],
    array[
      'Valid electrical licence',
      '3+ years of site experience',
      'Own transport preferred',
      'Comfortable working at height'
    ],
    'electrical', 'Bengaluru', 'on-site', 'contract', 'mid',
    35000, 55000, 'INR', 'month', true, 'published', '2026-10-02T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000002',
    'Saffron Kitchens',
    'Weekend kitchen assistant',
    'Busy neighbourhood kitchen seeks reliable weekend help for prep, plating and basic cleaning. No formal qualification required — we train on the job. Ideal for someone looking for weekend work in Lucknow with steady hours.',
    array[
      'Prepare ingredients to the head chef specification',
      'Support plating during service',
      'Maintain a clean and safe prep area',
      'Assist with stock rotation'
    ],
    array[
      'Available Saturday and Sunday',
      'Food hygiene certificate not required',
      'Reliable and punctual'
    ],
    'hospitality', 'Lucknow', 'on-site', 'part-time', 'none',
    220, 300, 'INR', 'hour', true, 'published', '2026-10-08T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000003',
    'Northwind Logistics',
    'Warehouse picker-packers (night shift)',
    'Immediate start for night shift warehouse operatives. Duties include picking, packing and loading. Overtime available at weekends. Uniform provided.',
    array[
      'Pick and pack customer orders accurately',
      'Load and unload vehicles',
      'Carry out stock checks',
      'Follow health and safety procedures'
    ],
    array[
      'Able to work night shifts',
      'Comfortable lifting up to 20kg',
      'Basic numeracy'
    ],
    'logistics', 'Pune', 'on-site', 'temporary', 'entry',
    24000, 30000, 'INR', 'month', true, 'published', '2026-10-10T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000004',
    'Loom & Lattice',
    'Senior Product Designer (remote)',
    'Design-led furniture studio hiring a senior product designer to own end-to-end experience across web and showroom. You will work closely with engineering and merchandising. Strong systems thinking and a portfolio of shipped work required.',
    array[
      'Own the design system and its evolution',
      'Run discovery with customers and sales',
      'Prototype and validate with engineering',
      'Mentor two mid-level designers'
    ],
    array[
      '5+ years product design',
      'Fluent in design systems',
      'Portfolio of shipped work'
    ],
    'design', 'Remote', 'remote', 'full-time', 'senior',
    1800000, 2600000, 'INR', 'year', true, 'published', '2026-09-28T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000005',
    'Meridian Health',
    'Registered Nurse — general ward',
    'Ward nursing position for a registered nurse with valid Indian Nursing Council registration. Rotational shifts, generous leave, and structured professional development.',
    array[
      'Deliver planned patient care',
      'Administer medication safely',
      'Maintain accurate records',
      'Support junior staff and students'
    ],
    array[
      'Valid NCI registration',
      '2+ years ward experience',
      'Strong communication'
    ],
    'healthcare', 'Hyderabad', 'on-site', 'full-time', 'mid',
    45000, 62000, 'INR', 'month', true, 'published', '2026-10-05T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000006',
    'ClearLine Services',
    'Commercial cleaners — early morning shifts',
    'Office cleaning contracts across Mumbai require early morning cleaners. Shifts finish by 9am, leaving your day free. No experience needed.',
    array[
      'Clean office floors, washrooms and kitchens',
      'Restock consumables',
      'Follow checklists'
    ],
    array[
      'Able to start by 5am',
      'Attention to detail'
    ],
    'cleaning', 'Mumbai', 'on-site', 'part-time', 'none',
    18000, 23000, 'INR', 'month', true, 'published', '2026-10-11T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000007',
    'Frame & Focus',
    'Freelance video editor for social content',
    'We produce short-form brand content and need a freelance editor comfortable with fast turnarounds. Adobe Premiere and After Effects expected. Project-based engagement.',
    array[
      'Edit long-form footage into short clips',
      'Apply brand templates and motion graphics',
      'Deliver within agreed deadlines'
    ],
    array[
      '2+ years editing experience',
      'Showreel required',
      'After Effects proficiency'
    ],
    'media', 'Remote', 'remote', 'freelance', 'mid',
    15000, 40000, 'INR', 'project', true, 'published', '2026-10-09T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000008',
    'Tandem Labs',
    'Junior Frontend Developer (React)',
    'Entry level frontend role for a developer who knows React and wants to grow. You will ship features alongside two senior engineers with regular review.',
    array[
      'Build and test React components',
      'Fix bugs raised in the issue tracker',
      'Write unit tests for new features'
    ],
    array[
      'React fundamentals',
      'HTML and CSS fluency',
      'Eagerness to learn'
    ],
    'engineering', 'Bengaluru', 'hybrid', 'full-time', 'entry',
    700000, 1000000, 'INR', 'year', true, 'published', '2026-10-12T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000009',
    'Green Acre Farms',
    'Seasonal harvest workers (gig)',
    'Paid daily work for seasonal fruit harvest. Start immediately, payment on completion of each day. Transport from the village centre provided.',
    array[
      'Pick and grade fruit',
      'Load crates',
      'Keep the grading area tidy'
    ],
    array[
      'Able to work outdoors',
      'Minimum 4 hour availability'
    ],
    'construction', 'Nashik', 'on-site', 'gig', 'none',
    900, 1200, 'INR', 'day', true, 'published', '2026-10-13T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000010',
    'Ledgerworks',
    'Bookkeeper (part-time, remote)',
    'Part-time bookkeeper for a small services firm. Reconciliation, invoicing and monthly reporting. Tally or Zoho Books experience preferred.',
    array[
      'Bank reconciliation',
      'Accounts payable and receivable',
      'Monthly management pack'
    ],
    array[
      '3+ years bookkeeping',
      'Tally or Zoho proficiency'
    ],
    'finance', 'Remote', 'remote', 'part-time', 'mid',
    300, 450, 'INR', 'hour', true, 'published', '2026-10-01T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000011',
    'Spark Retail',
    'Store assistant — festive season',
    'Seasonal retail assistants for our festive period. Customer service, stock handling and till work. Staff discount included.',
    array[
      'Serve customers on the shop floor',
      'Handle deliveries',
      'Keep displays tidy'
    ],
    array[
      'Friendly and presentable',
      'Available on weekends'
    ],
    'retail', 'Delhi', 'on-site', 'temporary', 'none',
    16000, 21000, 'INR', 'month', true, 'published', '2026-10-14T09:00:00Z'
  ),
  (
    'd0000000-0000-4000-8000-000000000012',
    'Steelwood Build',
    'Skilled carpenters for site work',
    'Carpenters required for a commercial fit-out. Formwork, joinery and finishing. CIS-style daily pay, tools supplied.',
    array[
      'Set out and install joinery',
      'Read technical drawings',
      'Maintain site cleanliness'
    ],
    array[
      '5+ years site carpentry',
      'Own hand tools',
      'Valid site induction'
    ],
    'construction', 'Gurugram', 'on-site', 'contract', 'senior',
    750, 950, 'INR', 'day', true, 'published', '2026-09-30T09:00:00Z'
  )
on conflict (id) do nothing;
