-- Client feedback 261208: several admins per group (set_group_admin_role). The D10 index kept one
-- admin per group ("drop to allow co-admins", 20261018120000_chats.sql). Safe for the older live
-- build: its set_group_admin demotes the other admins first, and nothing else needs the index.
drop index public.chat_one_admin;
