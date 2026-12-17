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

// class Solution {
// public:
//     int findKthLargest(vector<int>& nums, int k) {
//         // 第 k 大（1-based）对应从大到小排序后的下标 k - 1
//         auto targetIt = nums.begin() + (k - 1);
//         std::nth_element(nums.begin(), targetIt, nums.end(), std::greater<int>());
//         return *targetIt;
//     }
// };


/*

用带随机 pivot 的 Quickselect（快速选择） 解 215. Kth Largest Element in an Array，核心是利用分区（partition）把数组分成两块，只往包含目标下标的那一侧继续递归/循环，从而把平均时间复杂度降到 $O(n)$。
1. 下标怎么对应“第 $k$ 大”？
假设数组按降序（从大到小）排列，下标从 0 开始（0-based）：
第 1 大在下标 0
第 2 大在下标 1
……
第 $k$ 大就在降序数组中的下标 targetIdx = k - 1。
只要一次划分后，某个枢轴元素最终落在了下标 pivotIdx（且我们约定左边放比 pivot 大的元素，右边放比 pivot 小的元素），那么：
pivotIdx == targetIdx：找到了，直接返回 nums[pivotIdx]；
pivotIdx > targetIdx：第 $k$ 大在更靠前（更大值）的一侧，去 [left, pivotIdx - 1] 找；
pivotIdx < targetIdx：第 $k$ 大在更靠后（更小值）的一侧，去 [pivotIdx + 1, right] 找。
2. C++ 手写代码（带随机 pivot + 三路分区防重复元素退化）
如果数组里有大量重复元素（比如全是一堆 5），普通二分式 partition 每次可能只挪动很少元素。写三路划分（大于 pivot、等于 pivot、小于 pivot）能顺便把相等的元素集中到中间，遇到大量重复值时更快、更稳：

*/

#include <random>
#include <utility>
#include <vector>

class Solution {
public:
    int findKthLargest(std::vector<int>& nums, int k) {
        int n = static_cast<int>(nums.size());
        int targetIdx = k - 1;  // 降序视角下，第 k 大对应下标 k - 1
        int left = 0;
        int right = n - 1;

        static std::mt19937 rng{std::random_device{}()};

        while (left <= right) {
            std::uniform_int_distribution<int> dist(left, right);
            int pivot = nums[dist(rng)];

            // 三路划分（降序语义）：
            // [left, lt - 1]     : > pivot
            // [lt, gt]           : == pivot
            // [gt + 1, right]    : < pivot
            int lt = left;
            int i = left;
            int gt = right;

            while (i <= gt) {
                if (nums[i] > pivot) {
                    std::swap(nums[lt++], nums[i++]);
                } else if (nums[i] < pivot) {
                    std::swap(nums[i], nums[gt--]);
                } else {
                    ++i;
                }
            }

            if (targetIdx < lt) {
                right = lt - 1;
            } else if (targetIdx > gt) {
                left = gt + 1;
            } else {
                // targetIdx 落在 [lt, gt] 区间内，元素值都等于 pivot
                return pivot;
            }
        }

        return -1;  // 合法输入下不会走到这里
    }
};
