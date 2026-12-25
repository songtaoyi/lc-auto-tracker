class Solution {
public:
    double findMedianSortedArrays(vector<int>& nums1, vector<int>& nums2) {
        int size1 = static_cast<int>(nums1.size());
        int size2 = static_cast<int>(nums2.size());
        
        if(size1 > size2){
            return findMedianSortedArrays(nums2, nums1);
        }
        

        int rt = size1;
        int lt = 0;
        // 定义 i 为 从 nums1 中分到左半边的元素个数，它的取值范围是 [0,
        // size1]（注意是闭区间，包含 0 和 size1）： i = 0：代表 nums1
        // 全部在右半边（直接覆盖了 nums1[0] > nums2[size2 - 1] 和 size1 == 0
        // 的情况）。 i = size1：代表 nums1 全部在左半边（直接覆盖了 nums1[size1
        // - 1] < nums2[0] 的情况）。

        int left1, right1, left2, right2;

        int leftTotal = (size1 + size2 + 1) / 2;

        do {
            int i = lt + (rt - lt)/2;
            int j = leftTotal - i;
            left1 = (i == 0) ? INT_MIN : nums1[i - 1];
            right1 = (i == size1) ? INT_MAX : nums1[i];
            left2 = (j == 0) ? INT_MIN : nums2[j - 1];
            right2 = (j == size2) ? INT_MAX : nums2[j];

            if (left1 > right2)
                rt = i-1;
            else
                lt = i+1;
        } while (left1 > right2 || left2 > right1); 

        if ((size1 + size2) % 2 == 0)
            return (max(left1, left2) + min(right1, right2)) / 2.0;
        else
            return max(left1, left2);
    }
};