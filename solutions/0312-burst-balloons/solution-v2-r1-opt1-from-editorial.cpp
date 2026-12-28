class Solution {
public:
    int maxCoins(vector<int>& nums) {
        // dp[i][j] 为：戳爆开区间 (i, j) 内所有气球（不含 i 和
        // j）能获得的最大硬币数。 i<j !
        vector<int> val;
        val.reserve(nums.size() + 2);
        val.push_back(1);
        for (int num : nums) {
            if (num > 0) val.push_back(num);
        }
        val.push_back(1);

        int size = val.size();
        // 2. 连续内存（1D 扁平化，避免 vector<vector<int>> 的堆碎片和二级寻址）
        vector<int> dp(size * size, 0);

        for (int len = 2; len < size; ++len) {
            for (int i = 0; i + len < size; ++i) {
                int j = i + len;
                // 3. 提到 k 循环外，减少重复乘法和 2D 内存读写
                int edge = val[i] * val[j];
                int best = 0;
                int row_i = i * size;
                for (int k = i + 1; k < j; ++k) {
                    int coins = dp[row_i + k] + dp[k * size + j] + edge * val[k];
                    if (coins > best) best = coins;
                }
                dp[row_i + j] = best;
            }
        }

        return dp[size - 1]; // 等价于 dp[0][size - 1]
    }
};