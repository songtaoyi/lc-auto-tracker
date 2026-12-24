class Solution {
public:
    double findMedianSortedArrays(vector<int>& nums1, vector<int>& nums2) {
        int size1 = static_cast<int>(nums1.size());
        int size2 = static_cast<int>(nums2.size());
        
        if(size1 > size2){
            swap(nums1, nums2);
            swap(size1, size2);
        }
        

        int rt = size1;
        int lt = 0;
        int i = lt + (rt - lt)/2;


        // 定义 i 为 从 nums1 中分到左半边的元素个数，它的取值范围是 [0,
        // size1]（注意是闭区间，包含 0 和 size1）： i = 0：代表 nums1
        // 全部在右半边（直接覆盖了 nums1[0] > nums2[size2 - 1] 和 size1 == 0
        // 的情况）。 i = size1：代表 nums1 全部在左半边（直接覆盖了 nums1[size1
        // - 1] < nums2[0] 的情况）。

        int leftTotal = (size1 + size2 + 1) / 2;
        int j = leftTotal - i;
        int left1 = (i == 0) ? INT_MIN : nums1[i - 1];
        int right1 = (i == size1) ? INT_MAX : nums1[i];
        int left2 = (j == 0) ? INT_MIN : nums2[j - 1];
        int right2 = (j == size2) ? INT_MAX : nums2[j];

        

        while (left1 > right2 || left2 > right1) {
            int i = lt + (rt - lt)/2;
            j = leftTotal - i;
            left1 = (i == 0) ? INT_MIN : nums1[i - 1];
            right1 = (i == size1) ? INT_MAX : nums1[i];
            left2 = (j == 0) ? INT_MIN : nums2[j - 1];
            right2 = (j == size2) ? INT_MAX : nums2[j];

            if (left1 > right2)
                // --i;
                rt = i-1;
            else
                // ++i;
                lt = i+1;
        }

        if ((size1 + size2) % 2 == 0)
            return (max(left1, left2) + min(right1, right2)) / 2.0;
        else
            return max(left1, left2);
    }
};