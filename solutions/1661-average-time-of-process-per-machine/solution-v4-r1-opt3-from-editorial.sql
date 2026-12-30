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

# 一次查表得到答案版本
-- SELECT
--     machine_id,
--     ROUND(
--         SUM(CASE WHEN activity_type = 'end' THEN timestamp ELSE -timestamp END)
--         / COUNT(DISTINCT process_id),
--         3
--     ) AS processing_time
-- FROM Activity
-- GROUP BY machine_id;

#防止脏数据版本
WITH ProcessTimes AS (
    SELECT
        machine_id,
        process_id,
        -- 防御 1：不写 ELSE 0，缺失时保持 NULL
        MAX(CASE WHEN activity_type = 'start' THEN timestamp END) AS start_time,
        MAX(CASE WHEN activity_type = 'end' THEN timestamp END) AS end_time
    FROM Activity
    GROUP BY machine_id, process_id
    -- 防御 2：只保留既有 start 又有 end、且各自严格只出现 1 次的进程
    HAVING COUNT(CASE WHEN activity_type = 'start' THEN 1 END) = 1
       AND COUNT(CASE WHEN activity_type = 'end' THEN 1 END) = 1
)
SELECT
    machine_id,
    ROUND(AVG(end_time - start_time), 3) AS processing_time
FROM ProcessTimes
-- 防御 3：过滤掉时钟回拨/乱序导致的负数耗时
WHERE end_time >= start_time
GROUP BY machine_id;

