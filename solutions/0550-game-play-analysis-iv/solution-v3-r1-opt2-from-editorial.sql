# Write your MySQL query statement below
-- WITH ActivityRows AS (
--     SELECT
--         player_id,
--         event_date,
--     ROW_NUMBER() OVER(
--         PARTITION BY player_id
--         ORDER BY event_date ASC) AS rn
--     FROM Activity
-- ), JoinedActivity AS (
--     SELECT
--         a1.event_date,
--         a1.rn,
--         a2.event_date AS log_next_day
--     FROM ActivityRows a1
--     LEFT JOIN ActivityRows a2
--         ON a1.player_id = a2.player_id
--         AND a1.event_date = DATE_SUB(a2.event_date, INTERVAL 1 DAY)
-- )

-- SELECT
--     ROUND(1.0 * AVG(CASE WHEN log_next_day IS NOT NULL THEN 1 ELSE 0 END), 2) AS fraction
-- FROM JoinedActivity
-- WHERE rn = 1

-- 1. 可以砍掉一层多余的 CTE，并且把过滤条件提前（省掉全表自连接）
-- 你现在的写法是把整个 ActivityRows 全表拿去做 LEFT JOIN 自连接，最后才在最外层写 WHERE rn = 1。
-- 如果一个玩家登录了 100 天，这 100 行都会参与自连接，白白浪费了 99% 的连接开销。
-- 优化：只把 rn = 1 的行（每个玩家仅 1 行）作为 LEFT JOIN 的左表，右表直接连原表 Activity。这样驱动表被压缩到最小。
-- 2. 边界小隐患：同一天多条记录
-- 题目说明里保证 (player_id, event_date) 是联合主键，所以这里不会出问题；但如果是在真实业务表里，同一个玩家同一天可能登录多次，右表匹配上两行就会导致 LEFT JOIN 膨胀成 2 行，把分子分母都算重。
-- 右表或者整个 COUNT 逻辑里可以用 COUNT(DISTINCT ...) 或提前去重来防膨胀。
-- 3. DATE_SUB(a2.event_date, INTERVAL 1 DAY) 会让右表索引失效

-- 你在 ON 条件里写：
-- a1.event_date = DATE_SUB(a2.event_date, INTERVAL 1 DAY)
-- 这样是把函数套在了右表（被驱动表）的列 a2.event_date 上，优化器在查找 a2 时无法使用 (player_id, event_date) 索引，只能扫该玩家的所有记录。
-- 优化：把函数挪到左表（驱动表）上：
-- a2.event_date = DATE_ADD(a1.event_date, INTERVAL 1 DAY)

WITH FirstLogin AS (
    SELECT
        player_id,
        MIN(event_date) AS first_date
    FROM Activity
    GROUP BY player_id
)

SELECT 
    ROUND(
        COUNT(a.player_id)/ COUNT(*),
        2
    ) AS fraction
FROM FirstLogin f
LEFT JOIN Activity a
    ON a.player_id = f.player_id
   AND a.event_date = DATE_ADD(f.first_date, INTERVAL 1 DAY);