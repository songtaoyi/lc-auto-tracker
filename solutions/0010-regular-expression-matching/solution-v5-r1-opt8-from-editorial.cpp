// class Solution {
// public:
//     bool isMatch(string s, string p) {
//         vector<vector<int8_t>> memo(s.size() + 1, vector<int8_t>(p.size() + 1, -1));
//         return dfs(s, p, 0, 0, memo);
//     }

// private:
//     bool dfs(const string& s, const string& p, int sIndex, int pIndex,
//              vector<vector<int8_t>>& memo) {
//         if (memo[sIndex][pIndex] != -1) {
//             return memo[sIndex][pIndex];
//         }
//         bool ans = false;

//         if (pIndex >= p.size()) {
//             // 1. p 走完了，看 s 是否也走完
//             ans = (sIndex >= s.size());
//         } else {
//             bool firstMatch = (sIndex < s.size()) &&
//                               (p[pIndex] == s[sIndex] || p[pIndex] == '.');
//             if (pIndex + 1 < p.size() && p[pIndex + 1] == '*') {
//                 ans = dfs(s, p, sIndex, pIndex + 2, memo) ||
//                       (firstMatch && dfs(s, p, sIndex + 1, pIndex, memo));
//             } else {
//                 // 普通字符或单个 '.'，两边各走一步
//                 ans = firstMatch && dfs(s, p, sIndex + 1, pIndex + 1, memo);
//             }
//         }
//         memo[sIndex][pIndex] = ans ? 1 : 0;
//         return ans;
//     }
// };


class Solution {
public:
    bool isMatch(string s, string p) {
        int m = s.size(), n = p.size();
        // dp[i][j] 表示 s[i..] 和 p[j..] 是否匹配
        vector<vector<bool>> dp(m + 1, vector<bool>(n + 1, false));
        dp[m][n] = true; // 对应 pIndex >= p.size() && sIndex >= s.size()

        for (int i = m; i >= 0; --i) {
            for (int j = n - 1; j >= 0; --j) {
                bool firstMatch = (i < m) && (p[j] == s[i] || p[j] == '.');
                if (j + 1 < n && p[j + 1] == '*') {
                    dp[i][j] = dp[i][j + 2] || (firstMatch && dp[i + 1][j]);
                } else {
                    dp[i][j] = firstMatch && dp[i + 1][j + 1];
                }
            }
        }
        return dp[0][0];
    }
};
