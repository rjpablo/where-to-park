-- A third listing type: a park, roadside, or other space that is not a business or a home.
-- Add the enum value only. Using it in the same transaction is not allowed.

ALTER TYPE listing_type ADD VALUE IF NOT EXISTS 'public';
