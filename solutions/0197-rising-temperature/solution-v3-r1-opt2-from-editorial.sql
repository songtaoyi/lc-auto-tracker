# Write your MySQL query statement below
-- SELECT w2.id
-- FROM Weather w1
-- INNER JOIN Weather w2
--     ON DATE_ADD(w1.recordDate, INTERVAL 1 DAY) = w2.recordDate
-- WHERE w1.temperature < w2.temperature;

#Window function
WITH WeatherWithPrev AS (
    SELECT
        id,
        recordDate,
        temperature,
        LAG(recordDate) OVER (ORDER BY recordDate) AS prev_date,
        LAG(temperature) OVER (ORDER BY recordDate) AS prev_temp
    FROM Weather
)
SELECT id
FROM WeatherWithPrev
WHERE recordDate = DATE_ADD(prev_date, INTERVAL 1 DAY)
  AND temperature > prev_temp;
