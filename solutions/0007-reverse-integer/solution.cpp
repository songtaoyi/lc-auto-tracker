// class Solution {
// public:
//     int reverse(int x) {
//         stack<int> s;
//         while (x) {
//             s.push(x % 10);
//             x = x / 10;
//         }
//         int ans = 0;
//         int base = 1;
//         while (!s.empty()) {
//             if (s.top() >= 0) {
//                 if (ans/10 < INT_MAX/10 - s.top()* (base/10)  || (ans/10 ==
//                 INT_MAX/10 - s.top()* (base/10) &&  ans%10 <=  INT_MAX %10))
//                 {
//                     ans += s.top() * base;
//                     s.pop();
//                     if(!s.empty())
//                         base *= 10;

//                 } else
//                     return 0;
//             } else {
//                 if (ans/10 > INT_MIN/10 - s.top() * (base/10) || (ans/10 ==
//                 INT_MIN/10 - s.top()* (base/10) &&  ans%10 >=  INT_MIN %10))
//                 {
//                     ans += s.top() * base;
//                     s.pop();
//                     if(!s.empty())
//                         base *= 10;
//                 } else
//                     return 0;
//             }
//         }
//         return ans;
//     }
// };

class Solution {
public:
    int reverse(int x) {
        int ans = 0;
        while (x) {
            int digit = x % 10;
            x /= 10;

            // 在执行 ans * 10 之前拦截正数溢出（INT_MAX = 2147483647）
            if (ans > INT_MAX / 10 ||
                (ans == INT_MAX / 10 && digit > INT_MAX % 10)) {
                return 0;
            }
            // 在执行 ans * 10 之前拦截负数溢出（INT_MIN = -2147483648）
            if (ans < INT_MIN / 10 ||
                (ans == INT_MIN / 10 && digit < INT_MIN % 10)) {
                return 0;
            }
            ans = ans * 10 + digit;
        }
        return ans;
    }
};