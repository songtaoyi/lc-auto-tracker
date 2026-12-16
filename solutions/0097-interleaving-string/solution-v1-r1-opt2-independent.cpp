class Solution {
public:
    bool isInterleave(string s1, string s2, string s3) {
        int m = static_cast<int>(s1.size());
        int n = static_cast<int>(s2.size());
        if (m + n != s3.size())
            return false;
        if (s3.empty())
            return true;

        vector<vector<bool>> dp(m + 1, vector<bool>(n + 1, false));
        dp[0][0] = true;

        for (int i = 1; i < m + 1; ++i) {
            if (s1[i-1] == s3[i-1])
                dp[i][0] = dp[i-1][0];
        }
        

        for (int j = 1; j < n + 1; ++j) {
            if (s2[j-1] == s3[j-1])
                dp[0][j] = dp[0][j-1];
        }

        for (int i = 1; i <= m; ++i) {
            for (int j = 1; j <= n; ++j) {
                if (dp[i - 1][j] && s1[i - 1] == s3[i + j - 1])
                    dp[i][j] = true ;
                if (dp[i][j - 1] && s2[j - 1] == s3[i + j - 1])
                    dp[i][j] = true;
            }
        }
        return dp[m][n];
    }
};