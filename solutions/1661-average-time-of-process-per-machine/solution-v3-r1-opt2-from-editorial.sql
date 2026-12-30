# Write your MySQL query statement below
-- WITH ActivityDetails AS (
--     SELECT 
--         machine_id, 
--         process_id,
--         MAX(CASE WHEN activity_type = 'start' THEN timestamp END) AS start_time,
--         MAX(CASE WHEN activity_type = 'end' THEN timestamp END) AS end_time
--     FROM Activity
--     GROUP BY machine_id, process_id
-- )
-- SELECT machine_id,
--     ROUND(AVG(end_time - start_time), 3) AS processing_time
-- FROM ActivityDetails
-- GROUP BY machine_id;

SELECT
    machine_id,
    ROUND(
        SUM(CASE WHEN activity_type = 'end' THEN timestamp ELSE -timestamp END)
        / COUNT(DISTINCT process_id),
        3
    ) AS processing_time
FROM Activity
GROUP BY machine_id;
