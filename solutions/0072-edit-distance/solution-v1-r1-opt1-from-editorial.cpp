// class Solution {
// public:
//     int minDistance(string word1, string word2) {
//         int size1 = static_cast<int>(word1.size());
//         int size2 = static_cast<int>(word2.size());
//         vector<vector<int>> dp(size1 + 1, vector<int>(size2 + 1));
//         // target 已经确定，为word2
//         // 定义 dp[i][j] 表示：把 word1 的前 i 个字符转换成 word2 的前 j
//         // 个字符，所需要的最少操作数（下标 0 表示空串 ""）
//         for (int i = 0; i <= size1; ++i) {
//             dp[i][0] = i;
//         }

//         for (int i = 0; i <= size2; ++i) {
//             dp[0][i] = i;
//         }

//         for (int i = 1; i <= size1; ++i) {
//             for (int j = 1; j <= size2; ++j) {
//                 if (word1[i - 1] == word2[j - 1])
//                     dp[i][j] = dp[i - 1][j - 1];
//                 else {
//                     dp[i][j] =
//                         1 + min({dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]});
//                 }
//             }
//         }
//         return dp[size1][size2];
//     }
// };


#include <algorithm>
#include <string>
#include <vector>
using namespace std;

class Solution {
public:
    int minDistance(string word1, string word2) {
        int size1 = static_cast<int>(word1.size());
        int size2 = static_cast<int>(word2.size());
        if (size1 == 0) return size2;
        if (size2 == 0) return size1;

        // dp[j] 表示当前行下，word1 前 i 个字符转成 word2 前 j 个字符的最少操作数
        vector<int> dp(size2 + 1);
        for (int j = 0; j <= size2; ++j) {
            dp[j] = j;
        }

        for (int i = 1; i <= size1; ++i) {
            int prevDiag = dp[0]; // 保存上一行的 dp[j - 1]
            dp[0] = i;            // word1 前 i 个字符转为空串需要 i 次删除

            for (int j = 1; j <= size2; ++j) {
                int temp = dp[j]; // 记录当前行更新前的 dp[j]（即下一轮的左上角）
                if (word1[i - 1] == word2[j - 1]) {
                    dp[j] = prevDiag;
                } else {
                    // 替换、删除、插入三种操作取最少次数 + 1
                    dp[j] = 1 + min({prevDiag, dp[j], dp[j - 1]});
                }
                prevDiag = temp;
            }
        }

        return dp[size2];
    }
};