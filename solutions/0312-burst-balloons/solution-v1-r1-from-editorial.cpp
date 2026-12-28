class Solution {
public:
    int maxCoins(vector<int>& nums) {
        // dp[i][j] 为：戳爆开区间 (i, j) 内所有气球（不含 i 和
        // j）能获得的最大硬币数。 i<j !
        int size = nums.size() + 2;
        vector<int> newNums;
        newNums.reserve(size);
        newNums.emplace_back(1);
        for (auto num : nums) {
            newNums.emplace_back(num);
        }
        newNums.emplace_back(1);
        vector<vector<int>> dp(size, vector<int>(size));

        for (int len = 2; len < size; ++len) {
            for (int i = 0; i + len < size; ++i) {
                int j = i + len;
                for (int k = i + 1; k < j; ++k) {
                    int coins = newNums[i] * newNums[k] * newNums[j];
                    dp[i][j] = max(dp[i][j], dp[i][k] + dp[k][j] + coins);
                }
            }
        }

        return dp[0][size-1];
    }
};