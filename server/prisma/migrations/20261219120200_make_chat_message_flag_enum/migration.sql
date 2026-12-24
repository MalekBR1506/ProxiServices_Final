-- The flag column becomes an enum. No data is rewritten: the existing values are already
-- 'off_topic', 'abusive' or 'harmful' (or NULL), and MariaDB strict mode fails loudly on any other.
ALTER TABLE `chat_messages` MODIFY `flag` ENUM('off_topic', 'abusive', 'harmful') NULL;
