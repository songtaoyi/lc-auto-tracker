# Write your MySQL query statement below
WITH ActivityRows AS (
    SELECT
        player_id,
        event_date,
    ROW_NUMBER() OVER(
        PARTITION BY player_id
        ORDER BY event_date ASC) AS rn
    FROM Activity
), JoinedActivity AS (
    SELECT
        a1.event_date,
        a1.rn,
        a2.event_date AS log_next_day
    FROM ActivityRows a1
    LEFT JOIN ActivityRows a2
        ON a1.player_id = a2.player_id
        AND a1.event_date = DATE_SUB(a2.event_date, INTERVAL 1 DAY)
)

SELECT
    ROUND(1.0 * AVG(CASE WHEN log_next_day IS NOT NULL THEN 1 ELSE 0 END), 2) AS fraction
FROM JoinedActivity
WHERE rn = 1