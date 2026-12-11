class Solution {
public:
    string longestPalindrome(string s) {
        if (s.empty()) return "";
        
        int start = 0;    // 记录最长回文子串的起始索引
        int maxLen = 0;   // 记录最长回文子串的长度

        // 辅助 lambda 函数：从中心向两边扩散，返回回文串的长度

        auto expand = [=](int left, int right) {
            while(left >=0 && right < s.size() && s[left] == s[right]){
                left--;
                right++;
            }
            return right - left - 1;
        };

        // auto expand = [&](int left, int right) {
        //     while (left >= 0 && right < s.size() && s[left] == s[right]) {
        //         left--;
        //         right++;
        //     }
        //     // 退出循环时 s[left] != s[right]，实际回文长度为 (right - 1) - (left + 1) + 1
        //     return right - left - 1;
        // };

        for (int i = 0; i < s.size(); ++i) {
            // 1. 奇数长度的回文（以 s[i] 为单字符中心）
            int len1 = expand(i, i);
            // 2. 偶数长度的回文（以 s[i] 和 s[i+1] 之间的空隙为中心）
            int len2 = expand(i, i + 1);

            int currentMax = std::max(len1, len2);

            // 如果当前找到的更长，更新记录
            if (currentMax > maxLen) {
                maxLen = currentMax;
                // 根据当前中心和长度计算子串在原字符串中的起始位置
                start = i - (currentMax - 1) / 2;
            }
        }

        // 只有在最后确定了最大长度和起点后，才截取一次字符串
        return s.substr(start, maxLen);
    }
};