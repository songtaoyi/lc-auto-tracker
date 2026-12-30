# Write your MySQL query statement below
-- SELECT a1.machine_id, AVG(period)
-- FROM Activity a1 
-- INNER JOIN Activity a2
-- ON a1.process_id = a2.process_id
--     AND a1.machine_id = a2.machine_id

WITH ActivityDetails AS (
    SELECT 
        machine_id, 
        process_id,
        MAX(CASE WHEN activity_type = 'start' THEN timestamp END) AS start_time,
        MAX(CASE WHEN activity_type = 'end' THEN timestamp END) AS end_time
    FROM Activity
    GROUP BY machine_id, process_id
)
SELECT machine_id,
    ROUND(AVG(end_time - start_time), 3) AS processing_time
FROM ActivityDetails
GROUP BY machine_id;

