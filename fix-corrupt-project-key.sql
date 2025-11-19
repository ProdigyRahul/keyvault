-- Fix corrupt UserProjectKey after database reset
-- This script deletes the corrupt project and recreates it

-- 1. Find corrupt UserProjectKey
SELECT * FROM "UserProjectKey"
WHERE "projectId" = 'euzpbnpzzttja77xk359jdni'
AND "userId" = 'aXkL1jOuEc06TMRLL2yIFJ9d3psBfHv9';

-- 2. Delete the corrupt UserProjectKey
DELETE FROM "UserProjectKey"
WHERE "projectId" = 'euzpbnpzzttja77xk359jdni'
AND "userId" = 'aXkL1jOuEc06TMRLL2yIFJ9d3psBfHv9';

-- 3. Delete the project (cascade will delete all related data)
DELETE FROM "Project" WHERE "id" = 'euzpbnpzzttja77xk359jdni';

-- Now recreate the project through the UI with your current vault key
