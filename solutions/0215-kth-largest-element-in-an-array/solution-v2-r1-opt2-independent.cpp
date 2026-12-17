// class Solution {
// public:
//     int findKthLargest(vector<int>& nums, int k) {
//         priority_queue<int, vector<int>, greater<>> pq;
//         for(const auto& num: nums){
//             if(pq.size()<k)
//                 pq.emplace(num);
//             else if(num >pq.top()){
//                 pq.emplace(num);
//                 pq.pop();
//             }
//         }
//         return pq.top();
//     }
// };

/*

1. 复杂度对比：堆 vs 快速选择（Quickselect）
你的小根堆方案
时间复杂度：$O(n \log k)$。遍历 $n$ 个元素，每次堆操作最多 $\log k$。当 $k$ 很小（如 $k = 1$ 或常数级）时接近 $O(n)$；当 $k \approx n/2$ 时是 $O(n \log n)$。
空间复杂度：$O(k)$。堆里最多存 $k$ 个元素。
优势：最稳、不怕极端用例、适合流式输入（数据是一边来一边问“当前第 $k$ 大是谁”时，堆是天然首选）。
快速选择 / std::nth_element（理论渐进最优）
平均时间复杂度：$O(n)$（最坏情况如果每次 pivot 都挑到极值，会退化到 $O(n^2)$；随机化 pivot 或用标准库 std::nth_element 可大幅降低退化概率）。
空间复杂度：$O(1)$（原地划分，不额外开堆空间）。
代价：会修改原数组 nums 的元素顺序，且最坏情况下不如堆稳定。

它只保证 *targetIt 落在“如果整个数组按降序排好后该在的位置”，左边全 $\ge$ 它、右边全 $\le$ 它，不需要把整个数组完全排完。
总结
如果面试官问“有没有更快/更省空间的解法”：答快速选择（Quickselect / std::nth_element），平均 $O(n)$ 时间、$O(1)$ 空间，但会改动原数组且最坏 $O(n^2)$。
如果追求稳定、不改原数组、或处理流式数据：你现在维护大小为 $k$ 的小根堆（$O(n \log k)$ 时间、$O(k)$ 空间）就是工程上最稳妥的解法。
*/

class Solution {
public:
    int findKthLargest(vector<int>& nums, int k) {
        // 第 k 大（1-based）对应从大到小排序后的下标 k - 1
        auto targetIt = nums.begin() + (k - 1);
        std::nth_element(nums.begin(), targetIt, nums.end(), std::greater<int>());
        return *targetIt;
    }
};
