# Write your MySQL query statement below
WITH FirstOrder AS(
    SELECT
        customer_id,
        MIN(order_date) AS order_date,
        MIN(customer_pref_delivery_date) AS customer_pref_delivery_date
    FROM Delivery
    GROUP BY customer_id
    HAVING order_date = MIN(order_date)
)

SELECT
    ROUND(100.0 * AVG(CASE WHEN order_date = customer_pref_delivery_date THEN 1 ELSE 0 END), 2) AS immediate_percentage
FROM FirstOrder;

