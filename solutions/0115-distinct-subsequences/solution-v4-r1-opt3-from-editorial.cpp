/*
以后怎么秒识别“该加 memo 了”？

只要你在写 DFS 时同时满足这两点，就说明一定有大量重复子问题：

题目问的是“方案数 / 最值 / 能不能”（而不是要你把所有具体路径打印出来）。
你递归函数的参数里，只有“当前位置/剩余状态”（比如 sIndex,
tIndex），没有依赖“之前具体怎么选的历史路径”。

顺手把 memo 的“查”（if (memo[...] != -1) return ...）和“存”（return memo[...] =
...）当成成对出现的模板，就再也不会漏掉了。
*/

// class Solution {
// public:
//     int numDistinct(string s, string t) {
//         if (s.size() < t.size())
//             return 0;
//         vector<vector<int>> memo(s.size(), vector<int>(t.size(), -1));
//         return dfs(0, s, t, 0, memo);
//     }

// private:
//     int dfs(int sIndex, const string& s, const string& t, int tIndex,
//             vector<vector<int>>& memo) {
//         if (tIndex == t.size()) {
//             return 1;
//         }

//         if (sIndex == s.size() || s.size() - sIndex < t.size() - tIndex)
//             return 0;

//         // ✅ 查表：如果算过，直接 O(1) 返回，不再重复递归
//         if (memo[sIndex][tIndex] != -1) {
//             return memo[sIndex][tIndex];
//         }

//         // 不选当前 s[sIndex]
//         int ways = dfs(sIndex + 1, s, t, tIndex, memo);
//         // 选当前 s[sIndex]（前提是字符匹配）
//         if (s[sIndex] == t[tIndex]) {
//             ways += dfs(sIndex + 1, s, t, tIndex + 1, memo);
//         }
//         return memo[sIndex][tIndex] = ways;
//     }
// };

class Solution {
public:
    int numDistinct(string s, string t) {
        int m = s.size(), n = t.size();
        if (m < n) return 0;

        // dp[j] 表示 s 的当前前缀中能凑出 t[0..j-1] 的方案数
        // 用 unsigned long long 防止中间状态溢出
        vector<unsigned long long> dp(n + 1, 0);
        dp[0] = 1;

        for (char c : s) {
            // 必须倒序更新，确保 dp[j - 1] 来自上一轮（不包含当前 c）
            for (int j = n; j >= 1; --j) {
                if (c == t[j - 1]) {
                    dp[j] += dp[j - 1];
                }
            }
        }
        return static_cast<int>(dp[n]);
    }
};
