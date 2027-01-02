# Write your MySQL query statement below
WITH MovieRatingCount AS (
    SELECT
        user_id,
        COUNT(movie_id) AS movie_num
    FROM MovieRating
    GROUP BY user_id
), MovieRatings AS(
    SELECT 
        movie_id,
        AVG(rating) AS avg_rate
    FROM MovieRating
    WHERE created_at BETWEEN '2020-02-01' AND '2020-02-29'
    GROUP BY movie_id
)

(
    SELECT 
        u.name AS results
    FROM MovieRatingCount m
    INNER JOIN Users u
        ON m.user_id = u.user_id
    WHERE m.movie_num = (SELECT MAX(movie_num) FROM MovieRatingCount)
    ORDER BY u.name
    LIMIT 1
)
UNION ALL
(
    SELECT 
        m.title AS results
    FROM MovieRatings mr
    INNER JOIN Movies m
        ON mr.movie_id = m.movie_id
    WHERE mr.avg_rate = (SELECT MAX(avg_rate) FROM MovieRatings)
    ORDER BY m.title
    LIMIT 1
)
