import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import nodemailer from 'npm:nodemailer@11.4.1';
import { createEmailHandler, transportOptions } from './handler.js';

const env = (name) => Deno.env.get(name);
const transport = nodemailer.createTransport(transportOptions(env));

Deno.serve(
  createEmailHandler({
    service: createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false },
    }),
    send: (message) => transport.sendMail({ from: env('SMTP_FROM'), ...message }),
    loadTemplate: () => Deno.readTextFile(new URL('./host-sign-in.html', import.meta.url)),
    secret: env('SEND_EMAIL_HOOK_SECRET'),
    supabaseUrl: env('SUPABASE_URL'),
  }),
);
