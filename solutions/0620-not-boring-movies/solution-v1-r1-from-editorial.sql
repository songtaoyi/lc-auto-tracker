# Write your MySQL query statement below
SELECT 
    id,
    movie,
    description,
    rating
FROM Cinema
WHERE
    (description <> 'boring'
    OR description IS NULL)
    AND MOD(id, 2) = 1
ORDER BY 
    rating DESC