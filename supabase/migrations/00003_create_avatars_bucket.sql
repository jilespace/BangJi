INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true);
CREATE POLICY "avatars_public_read" ON storage.objects
  FOR SELECT TO authenticated, anon USING (bucket_id = 'avatars');
CREATE POLICY "avatars_auth_insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars');