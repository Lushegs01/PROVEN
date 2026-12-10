-- Reference skill taxonomy. The Skills page has nothing to offer until this table has rows,
-- so ship the taxonomy as a migration instead of relying on seed.sql being run separately.
-- Safe to re-run: existing skill names are left untouched.
insert into public.skills(category_id,name)
select c.id, s.name from (values
  ('Technology','TypeScript'),('Technology','JavaScript'),('Technology','Python'),('Technology','Java'),('Technology','SQL'),('Technology','Web development'),('Technology','Mobile app development'),('Technology','Data analysis'),('Technology','Machine learning'),('Technology','Cloud computing'),('Technology','Cybersecurity'),('Technology','Product design'),('Technology','UI/UX design'),('Technology','Version control (Git)'),
  ('Engineering','CAD'),('Engineering','Circuit design'),('Engineering','Embedded systems'),('Engineering','Structural analysis'),('Engineering','Renewable energy systems'),('Engineering','Process engineering'),('Engineering','Quality control'),('Engineering','Technical drawing'),
  ('Agriculture','Crop management'),('Agriculture','Soil science'),('Agriculture','Irrigation management'),('Agriculture','Livestock management'),('Agriculture','Agribusiness'),('Agriculture','Food processing'),('Agriculture','Farm mechanisation'),
  ('Business','Project management'),('Business','Business analysis'),('Business','Digital marketing'),('Business','Sales'),('Business','Customer service'),('Business','Operations management'),('Business','Supply chain management'),('Business','Entrepreneurship'),
  ('Finance','Financial modelling'),('Finance','Bookkeeping'),('Finance','Financial analysis'),('Finance','Budgeting'),('Finance','Auditing'),('Finance','Taxation'),('Finance','Microsoft Excel'),
  ('Sciences','Research methods'),('Sciences','Laboratory techniques'),('Sciences','Statistical analysis'),('Sciences','Scientific writing'),('Sciences','Environmental monitoring'),('Sciences','Chemical analysis'),
  ('Education','Instructional design'),('Education','Lesson planning'),('Education','Tutoring'),('Education','Curriculum development'),('Education','Classroom management'),('Education','E-learning development'),
  ('Health-related disciplines','Health informatics'),('Health-related disciplines','First aid'),('Health-related disciplines','Public health research'),('Health-related disciplines','Patient care'),('Health-related disciplines','Health education'),('Health-related disciplines','Nutrition'),
  ('Communication','Technical writing'),('Communication','Public speaking'),('Communication','Copywriting'),('Communication','Content creation'),('Communication','Editing and proofreading'),('Communication','Social media management'),('Communication','Translation'),
  ('Creative arts','Graphic design'),('Creative arts','Photography'),('Creative arts','Video editing'),('Creative arts','Illustration'),('Creative arts','Animation'),('Creative arts','Music production'),
  ('Social sciences','Survey research'),('Social sciences','Policy analysis'),('Social sciences','Community development'),('Social sciences','Qualitative research'),('Social sciences','Monitoring and evaluation'),('Social sciences','Data collection')
) as s(category,name)
join public.skill_categories c on c.name=s.category
on conflict (name) do nothing;
