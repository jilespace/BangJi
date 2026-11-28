ALTER TABLE public.rooms ADD COLUMN IF NOT EXISTS qrcode_url text;

INSERT INTO storage.buckets (id, name, public) VALUES ('room-qrcodes', 'room-qrcodes', true);

CREATE POLICY "room-qrcodes public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'room-qrcodes');