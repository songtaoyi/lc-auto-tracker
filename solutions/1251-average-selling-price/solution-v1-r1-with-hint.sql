# Write your MySQL query statement below

SELECT
    p.product_id,
    CASE COALESCE(SUM(u.units), 0) 
        WHEN 0 THEN 0
        ELSE ROUND(COALESCE(SUM(p.price * u.units), 0)/COALESCE(SUM(u.units), 0), 2)
    END AS average_price
FROM Prices p
LEFT JOIN UnitsSold u
    ON (p.product_id = u.product_id
        AND u.purchase_date BETWEEN p.start_date AND p.end_date)
GROUP BY p.product_id


